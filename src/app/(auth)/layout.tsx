/**
 * Layout for the sign up / log in pages: full screen, no site header or
 * footer (like EquityEdge's and FTMO's account pages), in the homepage's
 * dark Nacelle look (.site-public).
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="site-public flex min-h-full flex-1 flex-col">{children}</div>;
}
