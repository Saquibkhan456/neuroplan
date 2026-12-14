// First-run screen.

export function vWelcome() {
  return `<div class="sp"></div><div class="center">
    <h1>What’s on your mind?</h1>
    <button class="bigmic" data-a="talk" aria-label="Tap and talk about what's on your mind"></button>
    <button class="link" data-a="go" data-v="dump/type">or type it</button>
  </div><div class="sp"></div>
  <button class="link quiet" data-a="go" data-v="settings">Settings</button>`;
}
