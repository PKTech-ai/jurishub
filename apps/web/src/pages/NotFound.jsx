export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
      <h1 className="font-display text-4xl">Página não encontrada</h1>
      <p className="text-sm text-text-light-secondary dark:text-dark-secondary">
        O conteúdo solicitado não existe ou foi movido.
      </p>
    </div>
  );
}
