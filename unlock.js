// Decrypts a protected case study in the browser. The page ships only ciphertext;
// the password never leaves the device. Once unlocked, the derived key is kept for
// this browser session so other protected pages open without asking again.
(function () {
  const el = document.getElementById("protected");
  if (!el) return;
  const payload = JSON.parse(el.dataset.payload);
  const STORE = "jl-case-key-v1";
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const form = document.getElementById("unlock-form");
  const input = document.getElementById("unlock-pw");
  const err = document.getElementById("unlock-err");

  async function deriveKey(password) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64(payload.salt), iterations: payload.iter, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      true,
      ["decrypt"],
    );
  }

  async function open(key) {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(payload.iv) }, key, b64(payload.data));
    el.innerHTML = new TextDecoder().decode(plain);
    el.removeAttribute("hidden");
    document.getElementById("unlock").remove();
    document.title = payload.title;
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  async function tryStored() {
    let raw;
    try { raw = sessionStorage.getItem(STORE); } catch { return; }
    if (!raw) return;
    try {
      const key = await crypto.subtle.importKey("raw", b64(raw), "AES-GCM", true, ["decrypt"]);
      await open(key);
    } catch {
      try { sessionStorage.removeItem(STORE); } catch {}
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.textContent = "";
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      const key = await deriveKey(input.value);
      await open(key);
      try {
        const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
        sessionStorage.setItem(STORE, btoa(String.fromCharCode(...raw)));
      } catch {}
    } catch {
      err.textContent = "That password didn't work. Check it and try again.";
      button.disabled = false;
      input.select();
    }
  });

  tryStored();
})();
