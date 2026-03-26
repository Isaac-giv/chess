import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-neutral-900 flex flex-col items-center justify-center text-white">
      <h1 className="text-5xl font-bold mb-4 tracking-tight">3D Board Games</h1>
      <p className="text-neutral-400 mb-12 text-lg">Choose a game to play</p>
      <div className="flex gap-8">
        <Link
          href="/chess"
          className="group flex flex-col items-center justify-center w-52 h-52 rounded-2xl bg-neutral-800 border border-neutral-700 hover:border-amber-500 hover:bg-neutral-700 transition-all duration-200 shadow-xl"
        >
          <span className="text-6xl mb-4">♟</span>
          <span className="text-2xl font-semibold group-hover:text-amber-400 transition-colors">Chess</span>
          <span className="text-neutral-500 text-sm mt-1">3D Board</span>
        </Link>
        <Link
          href="/checkers"
          className="group flex flex-col items-center justify-center w-52 h-52 rounded-2xl bg-neutral-800 border border-neutral-700 hover:border-red-500 hover:bg-neutral-700 transition-all duration-200 shadow-xl"
        >
          <span className="text-6xl mb-4">🔴</span>
          <span className="text-2xl font-semibold group-hover:text-red-400 transition-colors">Checkers</span>
          <span className="text-neutral-500 text-sm mt-1">3D Board</span>
        </Link>
      </div>
    </main>
  );
}
