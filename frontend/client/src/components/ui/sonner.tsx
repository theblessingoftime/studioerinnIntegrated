import { Toaster as Sonner, type ToasterProps } from "sonner";

// 網站固定淺色，通知也固定淺色。
// 原本用 next-themes 判斷，但 App 沒有它的 Provider，會變成跟著電腦系統的深色模式，
// 深色模式的電腦上會出現深色通知，跟網站不一致
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
