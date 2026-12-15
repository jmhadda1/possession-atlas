export default function Footer() {
  return (
    <footer className="border-t border-white/10">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-8 text-sm text-zinc-600 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>Possession Atlas</div>

        <div className="max-w-xl md:text-right">
          Model outputs are informational and educational.
          No outcome is guaranteed.
        </div>
      </div>
    </footer>
  );
}