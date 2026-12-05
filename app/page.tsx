import { Logo } from '@/components/Logo';

export default function Home() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'var(--obsidian)',
      }}
    >
      <Logo variant="white" height={64} />
    </main>
  );
}
