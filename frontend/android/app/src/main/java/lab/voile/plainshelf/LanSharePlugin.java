package lab.voile.plainshelf;

import android.Manifest;
import android.content.Intent;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lab.voile.plainshelf.gobind.mobile.Mobile;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Switches the LAN share. Go binds the listener here, so a refused address or
 * a busy port fails the call; LanShareService then holds it open.
 */
@CapacitorPlugin(
    name = "PlainShelfLanShare",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class LanSharePlugin extends Plugin {
    private static final String NSD_TYPE = "_webdav._tcp";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, JSObject> found = new LinkedHashMap<>();
    private final ArrayDeque<NsdServiceInfo> unresolved = new ArrayDeque<>();
    private final Set<String> present = new HashSet<>();
    private NsdManager.DiscoveryListener discovery;
    private boolean resolving;
    private boolean discoveryFailed;

    @Override
    public void load() {
        LanShareService.setListener(() -> {
            try {
                notifyListeners("lanShareChanged", status());
            } catch (Exception ignored) {
                // The page asks again when it next shows.
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        LanShareService.setListener(null);
        main.post(this::endDiscovery);
    }

    @PluginMethod
    public void startDiscovery(PluginCall call) {
        main.post(() -> {
            endDiscovery();
            discoveryFailed = false;
            discovery = new NsdManager.DiscoveryListener() {
                @Override
                public void onDiscoveryStarted(String type) {}

                @Override
                public void onDiscoveryStopped(String type) {}

                @Override
                public void onStartDiscoveryFailed(String type, int code) {
                    main.post(() -> {
                        discovery = null;
                        discoveryFailed = true;
                        publishFound();
                    });
                }

                @Override
                public void onStopDiscoveryFailed(String type, int code) {}

                @Override
                public void onServiceFound(NsdServiceInfo info) {
                    main.post(() -> {
                        if (discovery == null) return;
                        present.add(info.getServiceName());
                        unresolved.add(info);
                        resolveNext();
                    });
                }

                @Override
                public void onServiceLost(NsdServiceInfo info) {
                    main.post(() -> {
                        String name = info.getServiceName();
                        present.remove(name);
                        unresolved.removeIf(queued -> name.equals(queued.getServiceName()));
                        if (found.remove(name) != null) publishFound();
                    });
                }
            };
            try {
                nsd().discoverServices(NSD_TYPE, NsdManager.PROTOCOL_DNS_SD, discovery);
            } catch (RuntimeException e) {
                discovery = null;
                discoveryFailed = true;
            }
            publishFound();
            call.resolve();
        });
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        main.post(() -> {
            endDiscovery();
            call.resolve();
        });
    }

    private NsdManager nsd() {
        return getContext().getSystemService(NsdManager.class);
    }

    private void endDiscovery() {
        if (discovery != null) {
            try {
                nsd().stopServiceDiscovery(discovery);
            } catch (RuntimeException ignored) {
            }
        }
        discovery = null;
        unresolved.clear();
        present.clear();
        found.clear();
    }

    /** Before API 34 NsdManager resolves one service at a time (FAILURE_ALREADY_ACTIVE). */
    @SuppressWarnings("deprecation")
    private void resolveNext() {
        if (resolving || discovery == null || unresolved.isEmpty()) return;
        resolving = true;
        NsdServiceInfo next = unresolved.poll();
        try {
            nsd().resolveService(next, new NsdManager.ResolveListener() {
                @Override
                public void onResolveFailed(NsdServiceInfo info, int code) {
                    main.post(() -> {
                        resolving = false;
                        resolveNext();
                    });
                }

                @Override
                public void onServiceResolved(NsdServiceInfo info) {
                    main.post(() -> {
                        resolving = false;
                        if (discovery != null && present.contains(info.getServiceName())) addResolved(info);
                        resolveNext();
                    });
                }
            });
        } catch (RuntimeException e) {
            resolving = false;
            main.post(this::resolveNext);
        }
    }

    private void addResolved(NsdServiceInfo info) {
        Inet4Address ip = ipv4(info);
        if (!"plainshelf".equals(attribute(info, "app")) || ip == null) return;
        String path = attribute(info, "path");
        JSObject share = new JSObject();
        share.put("name", info.getServiceName());
        share.put("host", ip.getHostAddress());
        share.put("port", info.getPort());
        share.put("path", path == null || path.isEmpty() ? "/dav/" : path);
        found.put(info.getServiceName(), share);
        publishFound();
    }

    @SuppressWarnings("deprecation")
    private static Inet4Address ipv4(NsdServiceInfo info) {
        List<InetAddress> addresses = Build.VERSION.SDK_INT >= 34 ? info.getHostAddresses() : Collections.singletonList(info.getHost());
        for (InetAddress address : addresses) {
            if (address instanceof Inet4Address) return (Inet4Address) address;
        }
        return null;
    }

    private static String attribute(NsdServiceInfo info, String key) {
        byte[] value = info.getAttributes().get(key);
        return value == null ? null : new String(value, StandardCharsets.UTF_8);
    }

    private void publishFound() {
        JSObject out = new JSObject();
        out.put("shares", new JSArray(found.values()));
        out.put("failed", discoveryFailed);
        notifyListeners("lanSharesFound", out);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        try {
            LocalShelf.ensureStarted(getContext());
            call.resolve(status());
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), e);
        }
    }

    /** Asks for the notification permission first; the share starts whatever the answer. */
    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterNotificationPermission");
            return;
        }
        doStart(call);
    }

    @PermissionCallback
    private void afterNotificationPermission(PluginCall call) {
        doStart(call);
    }

    private void doStart(PluginCall call) {
        try {
            JSONArray ids = call.getArray("shelfIds", new JSArray());
            String host = LanShareService.lanAddress(getContext());
            if (host == null) {
                call.reject("not connected to Wi-Fi");
                return;
            }
            LocalShelf.ensureStarted(getContext());
            Mobile.startLANShare(host, ids.toString());
            Intent intent = new Intent(getContext(), LanShareService.class)
                .setAction(LanShareService.ACTION_START)
                .putExtra(LanShareService.EXTRA_HOST, host);
            try {
                ContextCompat.startForegroundService(getContext(), intent);
            } catch (RuntimeException e) {
                // No service, no share: nothing may listen without the notification.
                Mobile.stopLANShare();
                throw e;
            }
            call.resolve(status());
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            LocalShelf.ensureStarted(getContext());
            getContext().stopService(new Intent(getContext(), LanShareService.class));
            Mobile.stopLANShare();
            call.resolve(status());
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), e);
        }
    }

    @PluginMethod
    public void rotateToken(PluginCall call) {
        try {
            LocalShelf.ensureStarted(getContext());
            Mobile.rotateLANShareToken();
            JSObject next = status();
            notifyListeners("lanShareChanged", next);
            call.resolve(next);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), e);
        }
    }

    /** Go's LANShareState plus why the last share ended on its own. */
    private static JSObject status() throws Exception {
        JSObject out = JSObject.fromJSONObject(new JSONObject(Mobile.lanShareStatus()));
        String reason = LanShareService.endedReason();
        out.put("endedReason", reason == null ? "" : reason);
        out.put("idleLimitMinutes", LanShareService.IDLE_LIMIT_MS / 60000);
        return out;
    }
}
