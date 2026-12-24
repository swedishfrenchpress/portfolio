const PLAY = '<path d="M5.5 3.2v9.6a.6.6 0 0 0 .92.5l7.3-4.8a.6.6 0 0 0 0-1L6.42 2.7a.6.6 0 0 0-.92.5z"/>';
const PAUSE = '<rect x="4" y="3" width="2.75" height="10" rx=".9"/><rect x="9.25" y="3" width="2.75" height="10" rx=".9"/>';

/**
 * The one control an opened film has: play and pause, in its bottom right
 * corner. Films are always muted. Returns the button, kept in step with the
 * video however it starts or stops.
 */
export function playButton(video) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'play-button';
  const show = () => {
    button.setAttribute('aria-label', video.paused ? 'Play' : 'Pause');
    button.innerHTML = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${video.paused ? PLAY : PAUSE}</svg>`;
  };
  const toggle = () => (video.paused ? video.play().catch(() => {}) : video.pause());
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle();
  });
  video.addEventListener('play', show);
  video.addEventListener('pause', show);
  show();
  return button;
}
