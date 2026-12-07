interface StartupFailureText {
  title: string;
  description: string;
  reload: string;
}

const FALLBACK_TEXT: StartupFailureText = {
  title: 'PlainShelf could not start',
  description: 'Something went wrong while starting the app. Reloading may clear it; if it keeps happening, report the message below.',
  reload: 'Reload'
};

async function loadText(): Promise<StartupFailureText> {
  try {
    const { t } = await import('@/i18n');
    return {
      title: t('app.startupError.title'),
      description: t('app.startupError.description'),
      reload: t('app.startupError.reload')
    };
  } catch {
    return FALLBACK_TEXT;
  }
}

function describe(err: unknown): string {
  return err instanceof Error ? (err.stack ?? err.message) : String(err);
}

export async function showStartupFailure(root: HTMLElement, err: unknown): Promise<void> {
  console.error('PlainShelf failed to start:', err);
  const text = await loadText();

  const section = document.createElement('section');
  section.className = 'startup-failure panel';
  section.setAttribute('role', 'alert');

  const title = document.createElement('h2');
  title.textContent = text.title;
  const description = document.createElement('p');
  description.textContent = text.description;
  const detail = document.createElement('pre');
  detail.className = 'startup-failure-detail';
  detail.textContent = describe(err);
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.className = 'button primary';
  reload.textContent = text.reload;
  reload.addEventListener('click', () => window.location.reload());

  section.append(title, description, detail, reload);
  root.replaceChildren(section);
}
