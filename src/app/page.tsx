import { redirect } from 'next/navigation';

export default function HomePage() {
  // Default redirect to English login on
  // Middleware will handle locale detection
  redirect('/en/login');
}