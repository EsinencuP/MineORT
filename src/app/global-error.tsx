"use client";

import { useEffect } from "react";

/**
 * Last resort: the root layout itself failed, so the site styles are not there and everything the
 * page needs is written inline.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="ru">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: 24,
          boxSizing: "border-box",
          background: "#10160f",
          color: "#f2f5ef",
          fontFamily: "system-ui, sans-serif",
          lineHeight: 1.5,
        }}
      >
        <title>Сайт временно недоступен · MineOrt V</title>
        <main role="alert" style={{ maxWidth: 480 }}>
          <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>
            Сайт временно недоступен
          </h1>
          <p style={{ margin: "0 0 20px" }}>
            Мы не смогли загрузить MineOrt. Игровой сервер работает отдельно от
            сайта. Попробуйте ещё раз через минуту.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 48,
              padding: "0 24px",
              border: 0,
              borderRadius: 24,
              background: "#8fd14f",
              color: "#10160f",
              font: "inherit",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Попробовать ещё раз
          </button>
        </main>
      </body>
    </html>
  );
}
