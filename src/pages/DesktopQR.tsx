import { useEffect, useState } from 'react';

/** "Scan to open on your phone" card for desktop. In dev it points at the laptop's LAN address. */
export default function DesktopQR() {
  const target = __LAN_URL__ || window.location.href;
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    import('qrcode')
      .then((QR) => QR.toDataURL(target, { margin: 1, width: 264, color: { dark: '#050813', light: '#ffffff' } }))
      .then((url) => {
        if (alive) setImage(url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [target]);

  if (!image) return null;
  return (
    <section className="qr-card glass" aria-label="Open on your phone">
      <img src={image} alt="QR code to open this app on a phone" />
      <div>
        <h2 className="sheet__title">Scan to open on your phone</h2>
        <p>Point your phone camera at this code. Use the same Wi-Fi when running on a laptop.</p>
        <p>
          <code>{target}</code>
        </p>
      </div>
    </section>
  );
}
