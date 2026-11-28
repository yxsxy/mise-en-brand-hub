// Feature: temporary home page. The Hub shell replaces this in step 1 of the build.
// For now it links to the health check and the database setup.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <div>
        <p className="text-mute">Mise en Brand</p>
        <h1 className="text-3xl font-medium tracking-tight">The Hub is being built.</h1>
      </div>
      <nav className="flex flex-col gap-2">
        <a className="rounded-card border border-line bg-pane p-4 shadow-sm" href="/api/health">
          <span className="block font-medium">Health check</span>
          <span className="text-mute">Gemini, Tavily, ClickHouse and Figma</span>
        </a>
        <a className="rounded-card border border-line bg-pane p-4 shadow-sm" href="/api/setup">
          <span className="block font-medium">Database setup</span>
          <span className="text-mute">Creates the ClickHouse tables. Safe to run again.</span>
        </a>
      </nav>
    </main>
  );
}
