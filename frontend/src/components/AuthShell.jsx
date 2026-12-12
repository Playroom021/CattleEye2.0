import NavBar from "./NavBar";
import Footer from "./Footer";

// Page frame used by every auth page: NavBar + centered card + Footer.
export default function AuthShell({ title, subtitle, children, wide = false }) {
  return (
    <div className="page-bg min-h-screen">
      <NavBar />
      <main className="px-5 py-10 sm:px-8">
        <div
          className={`mx-auto w-full ${wide ? "max-w-xl" : "max-w-md"} rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8`}
        >
          <h1 className="text-2xl font-extrabold text-gray-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
          <div className="mt-2">{children}</div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
