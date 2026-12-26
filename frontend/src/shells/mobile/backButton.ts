import { App } from '@capacitor/app';
import { handleBack } from '@/composables/useBackHandler';

export async function installBackButton(): Promise<void> {
  await App.addListener('backButton', ({ canGoBack }) => {
    if (handleBack()) return;
    if (canGoBack) {
      window.history.back();
      return;
    }
    void App.exitApp();
  });
}
