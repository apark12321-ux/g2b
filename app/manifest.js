export default function manifest() {
  return {
    name: "입찰픽 · 후미디어 입찰관리",
    short_name: "입찰픽",
    description: "키워드에 맞는 나라장터 용역 공고를 모아 봅니다.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#eef1f0",
    theme_color: "#2F6BFF",
    lang: "ko",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
