import type { ReactNode } from 'react';
import styles from './screens.module.css';

type RetroWindowProps = {
  title: string;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
};

/** Win9x dialog: Vermilion active title bar in VT323, silver chrome. Buttons are decorative. */
export function RetroWindow({ title, children, className = '', bodyClassName = styles.winBody }: RetroWindowProps) {
  return (
    <div className={`${styles.win} ${className}`}>
      <div className={styles.titleBar}>
        <span className={styles.titleText} translate="no">{title}</span>
        <span className={styles.titleButtons} aria-hidden="true">
          <span className={`${styles.titleButton} ${styles.tbMin}`} />
          <span className={`${styles.titleButton} ${styles.tbMax}`} />
          <span className={`${styles.titleButton} ${styles.tbClose}`} />
        </span>
      </div>
      <div className={bodyClassName}>{children}</div>
    </div>
  );
}
