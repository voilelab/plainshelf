package lab.voile.plainshelf;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;

@CapacitorPlugin(name = "PlainShelfExternalOpen")
public class ExternalOpenPlugin extends Plugin {
    private static final String OPENED_COPIES_DIR = "opened";

    @PluginMethod
    public void open(PluginCall call) {
        String path = call.getString("path");
        String mimeType = call.getString("mimeType");
        if (path == null || mimeType == null) {
            call.reject("path and mimeType are required");
            return;
        }
        Uri uri;
        try {
            uri = FileProvider.getUriForFile(
                getContext(), getContext().getPackageName() + ".fileprovider", openedCopy(path));
        } catch (IOException | IllegalArgumentException error) {
            call.reject("The copy to open is unavailable", error);
            return;
        }
        call.resolve(new JSObject().put("code", launch(uri, mimeType)));
    }

    private File openedCopy(String path) throws IOException {
        File cacheDir = getContext().getCacheDir();
        File copies = new File(cacheDir, OPENED_COPIES_DIR).getCanonicalFile();
        File copy = new File(cacheDir, path).getCanonicalFile();
        if (!copy.getPath().startsWith(copies.getPath() + File.separator) || !copy.isFile()) {
            throw new IOException("not an opened copy");
        }
        return copy;
    }

    private String launch(Uri uri, String mimeType) {
        Intent intent = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, mimeType)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getActivity().startActivity(intent);
            return null;
        } catch (ActivityNotFoundException error) {
            return "NO_APP";
        } catch (RuntimeException error) {
            Log.w("PlainShelf", "Failed to open a file in another app", error);
            return "LAUNCH_FAILED";
        }
    }
}
