// Inline scripts that run before the first paint. They live outside the components: a value exported
// from a "use client" file reaches the server as a reference to the file, not as the text.

/** The chosen theme, so it never flashes and survives a reload. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("mo-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

/**
 * Telegram opens the Mini App with its data after "#"; the mark in the session storage keeps the
 * look after a full reload.
 */
export const MINIAPP_INIT_SCRIPT = `try{if(/[#&]tgWebAppData=/.test(location.hash))sessionStorage.setItem("mo-tg","1");if(sessionStorage.getItem("mo-tg"))document.documentElement.dataset.app="tg"}catch(e){}`;
