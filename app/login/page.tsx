'use client';
import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AuthLayout } from '@/components/layouts/auth-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Brain } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    const res = await signIn('credentials', { email, password, redirect: false });
    if (res?.error) { setError('Invalid email or password'); setLoading(false); }
    else router.push('/dashboard');
  };

  return (
    <AuthLayout title="AI Command Centre" description="Sign in to your business command centre">
      <div className="flex items-center gap-2 mb-6"><Brain className="h-8 w-8 text-primary" /><span className="font-display text-2xl font-bold tracking-tight">Command Centre</span></div>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        <div><Label htmlFor="email">Email</Label><Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" /></div>
        <div><Label htmlFor="password">Password</Label><Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" /></div>
        <Button type="submit" className="w-full" loading={loading}>Sign In</Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted-foreground">Don&apos;t have an account? <Link href="/signup" className="text-primary hover:underline">Sign up</Link></p>
    </AuthLayout>
  );
}
