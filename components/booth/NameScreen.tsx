'use client';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { CONFIG } from '@/lib/config';
import { sanitizeName } from '@/lib/name';
import { Bezel } from './Bezel';
import { RetroWindow } from './RetroWindow';
import styles from './screens.module.css';
import booth from './booth.module.css';

type NameScreenProps = {
  onSubmit(name: string): void;
  tray?: ReactNode;
};

export function NameScreen({ onSubmit, tray }: NameScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = sanitizeName(value);
    if (!name) {
      setInvalid(true);
      inputRef.current?.focus();
      return;
    }
    onSubmit(name);
  };

  return (
    <div className={booth.stage} data-name-screen>
      <Bezel
        tray={tray}
        steady={
          <div className={styles.nameLogo}>
            <Logo variant="white" height={88} />
          </div>
        }
      >
        <div className={`${styles.desk} ${styles.nameDesk}`}>
          <div className={styles.nameLayout}>
            <h1 className={styles.heading}>Masukkan nama kamu</h1>
            <RetroWindow title="nama_kamu.txt" className={styles.nameWin}>
              <form className={styles.form} onSubmit={submit} noValidate>
                <label className={styles.label} htmlFor="guest-name">
                  Nama kamu
                </label>
                <div className={styles.fieldRow}>
                  <input
                    ref={inputRef}
                    id="guest-name"
                    name="name"
                    className={styles.input}
                    value={value}
                    onChange={(e) => {
                      setValue(e.target.value);
                      if (invalid) setInvalid(false);
                    }}
                    maxLength={CONFIG.nameMax}
                    autoFocus
                    autoComplete="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    enterKeyHint="go"
                    aria-invalid={invalid || undefined}
                    aria-describedby={invalid ? errorId : undefined}
                  />
                  <button type="submit" className={styles.button}>
                    Mulai
                  </button>
                </div>
                <p id={errorId} className={styles.error} role="alert">
                  {invalid ? (
                    <>
                      <span className={styles.errorIcon} aria-hidden="true">
                        !
                      </span>
                      Tulis nama kamu dulu, ya.
                    </>
                  ) : null}
                </p>
              </form>
            </RetroWindow>
            <p className={styles.hint}>Tekan Enter, lalu bergaya di depan kamera.</p>
          </div>
        </div>
      </Bezel>
    </div>
  );
}
