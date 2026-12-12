import Link from 'next/link';

export default function Brand({ href = '/' }: { href?: string }) {
  return <Link className="hms-brand" href={href} aria-label="HMS home">
    <span className="hms-mark" aria-hidden="true">+</span><span>HMS</span>
  </Link>;
}
