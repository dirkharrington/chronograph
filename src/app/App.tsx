import styles from './App.module.css';

export function App() {
  return (
    <>
      <header className={styles['header']}>
        <span className={styles['name']}>Chronograph</span>
      </header>
      <main className={styles['main']}>
        <h1 className={styles['title']}>Ready</h1>
      </main>
    </>
  );
}
