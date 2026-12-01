// Mostrado instantaneamente ao trocar de página enquanto os dados carregam
export default function Carregando() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Carregando…</span>
      <div className="mb-2 h-7 w-64 rounded bg-linha" />
      <div className="mb-8 h-4 w-96 max-w-full rounded bg-linha/70" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="cartao h-28 p-4">
            <div className="mb-3 h-3 w-32 rounded bg-linha" />
            <div className="h-7 w-20 rounded bg-linha" />
          </div>
        ))}
      </div>
      <div className="cartao mt-6 h-64" />
    </div>
  );
}
