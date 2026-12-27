import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="OrderMatrix – Trang chủ">
      <span className="brand-mark">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
          <path d="m12 3 8.5 4.8-8.5 4.8-8.5-4.8L12 3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="m3.5 12 8.5 4.8 8.5-4.8m-17 4.2L12 21l8.5-4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>OrderMatrix</span>
    </Link>
  );
}
