// The Chess window. chess.com doesn't let other sites show it in a frame, so this opens it in a new tab.
// It is a button because the desktop opens links in its own Safari.
// Clicking the app's icon goes straight there (theme/apps.js); this shows when it is opened another way.
const el = (type, props) => ({ $$typeof: Symbol.for('react.transitional.element'), type, key: null, ref: null, props })
export default function Chess() {
  return el('div', {
    className: 'ls-chess',
    children: el('button', { type: 'button', onClick: () => window.open('https://www.chess.com/', '_blank', 'noopener'), children: 'Open Chess.com' }),
  })
}
