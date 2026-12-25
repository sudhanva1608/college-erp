type Tone = 'success' | 'warning' | 'error';
export function notify(message: string, tone: Tone = 'warning') {
  window.dispatchEvent(new CustomEvent('erp-notice', { detail: { message, tone } }));
}

export function confirmAction(message: string): Promise<boolean> {
  return new Promise(resolve => {
    window.dispatchEvent(new CustomEvent('erp-confirm', { detail: { message, resolve } }));
  });
}
