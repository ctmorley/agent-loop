import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth-guards";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { Zap, Code2, Rocket, ArrowRight } from "lucide-react";

export default async function HomePage() {
  const session = await getSession();

  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen flex flex-col bg-black">
      {/* Animated background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#00fff2]/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-[#ff00ea]/10 rounded-full blur-3xl animate-pulse delay-1000" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-[#bf00ff]/5 rounded-full blur-3xl" />
      </div>

      {/* Grid overlay */}
      <div className="fixed inset-0 bg-[linear-gradient(rgba(0,255,242,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(0,255,242,0.03)_1px,transparent_1px)] bg-[size:50px_50px] pointer-events-none" />

      {/* Header */}
      <header className="relative z-10 border-b border-[#222]">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/">
            <Logo size="md" />
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/login">
              <Button variant="ghost" className="text-gray-400 hover:text-white">
                Sign In
              </Button>
            </Link>
            <Link href="/register">
              <Button className="bg-[#00fff2] text-black hover:bg-[#00fff2]/90 font-semibold">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1 relative z-10">
        <section className="container mx-auto px-4 py-24 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#00fff2]/30 bg-[#00fff2]/5 text-[#00fff2] text-sm mb-8">
            <Zap className="h-4 w-4" />
            AI-Powered Development
          </div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6">
            <span className="text-white">Build Software</span>
            <br />
            <span className="gradient-text">Autonomously</span>
          </h1>
          <p className="text-xl text-gray-400 max-w-2xl mx-auto mb-10">
            Transform your requirements into working software with AI-powered
            development loops. No coding experience required.
          </p>
          <div className="flex gap-4 justify-center">
            <Link href="/register">
              <Button size="lg" className="bg-[#00fff2] text-black hover:bg-[#00fff2]/90 font-semibold px-8 group">
                Start Building Free
                <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
            <Link href="#features">
              <Button size="lg" variant="outline" className="border-[#222] hover:border-[#00fff2]/50 hover:bg-[#00fff2]/5">
                Learn More
              </Button>
            </Link>
          </div>

          {/* Stats */}
          <div className="mt-20 grid grid-cols-3 gap-8 max-w-2xl mx-auto">
            <div>
              <div className="text-3xl font-bold text-[#00fff2]">10x</div>
              <div className="text-sm text-gray-500">Faster Development</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-[#ff00ea]">0</div>
              <div className="text-sm text-gray-500">Coding Required</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-[#bf00ff]">24/7</div>
              <div className="text-sm text-gray-500">AI Availability</div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="py-24 border-t border-[#222]">
          <div className="container mx-auto px-4">
            <h2 className="text-3xl md:text-4xl font-bold text-center mb-4 text-white">
              How It Works
            </h2>
            <p className="text-gray-400 text-center mb-16 max-w-xl mx-auto">
              Three simple steps to transform your ideas into production-ready software
            </p>
            <div className="grid md:grid-cols-3 gap-8">
              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-r from-[#00fff2]/20 to-transparent rounded-xl blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative bg-[#0a0a0a] border border-[#222] rounded-xl p-8 hover:border-[#00fff2]/50 transition-colors">
                  <div className="w-14 h-14 bg-[#00fff2]/10 rounded-xl flex items-center justify-center mb-6 border border-[#00fff2]/30">
                    <Code2 className="h-7 w-7 text-[#00fff2]" />
                  </div>
                  <div className="text-[#00fff2] text-sm font-semibold mb-2">Step 1</div>
                  <h3 className="text-xl font-semibold mb-3 text-white">
                    Define Requirements
                  </h3>
                  <p className="text-gray-400">
                    Describe what you want to build in plain language or import
                    your PRD document.
                  </p>
                </div>
              </div>
              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-r from-[#ff00ea]/20 to-transparent rounded-xl blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative bg-[#0a0a0a] border border-[#222] rounded-xl p-8 hover:border-[#ff00ea]/50 transition-colors">
                  <div className="w-14 h-14 bg-[#ff00ea]/10 rounded-xl flex items-center justify-center mb-6 border border-[#ff00ea]/30">
                    <Zap className="h-7 w-7 text-[#ff00ea]" />
                  </div>
                  <div className="text-[#ff00ea] text-sm font-semibold mb-2">Step 2</div>
                  <h3 className="text-xl font-semibold mb-3 text-white">
                    AI Implements
                  </h3>
                  <p className="text-gray-400">
                    Claude breaks down your requirements and implements each
                    feature iteratively.
                  </p>
                </div>
              </div>
              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-r from-[#bf00ff]/20 to-transparent rounded-xl blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative bg-[#0a0a0a] border border-[#222] rounded-xl p-8 hover:border-[#bf00ff]/50 transition-colors">
                  <div className="w-14 h-14 bg-[#bf00ff]/10 rounded-xl flex items-center justify-center mb-6 border border-[#bf00ff]/30">
                    <Rocket className="h-7 w-7 text-[#bf00ff]" />
                  </div>
                  <div className="text-[#bf00ff] text-sm font-semibold mb-2">Step 3</div>
                  <h3 className="text-xl font-semibold mb-3 text-white">
                    Review & Ship
                  </h3>
                  <p className="text-gray-400">
                    Review changes, approve commits, and deploy your working
                    application.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Preview */}
        <section className="py-24 border-t border-[#222]">
          <div className="container mx-auto px-4 text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-4 text-white">Simple Pricing</h2>
            <p className="text-gray-400 mb-12">
              Start free, upgrade as you grow.
            </p>
            <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
              <div className="bg-[#0a0a0a] border border-[#222] rounded-xl p-8 hover:border-[#333] transition-colors">
                <h3 className="text-xl font-semibold mb-2 text-white">Free</h3>
                <p className="text-4xl font-bold mb-6 text-white">$0</p>
                <ul className="text-sm text-gray-400 space-y-3 text-left">
                  <li className="flex items-center gap-2">
                    <span className="text-[#00fff2]">+</span> 1 project
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#00fff2]">+</span> 50k tokens/month
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#00fff2]">+</span> 2 team members
                  </li>
                </ul>
              </div>
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-[#00fff2] to-[#ff00ea] rounded-xl blur opacity-30" />
                <div className="relative bg-[#0a0a0a] border-2 border-[#00fff2] rounded-xl p-8">
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-[#00fff2] text-black text-xs font-semibold rounded-full">
                    POPULAR
                  </div>
                  <h3 className="text-xl font-semibold mb-2 text-white">Starter</h3>
                  <p className="text-4xl font-bold mb-6 gradient-text">$29<span className="text-lg text-gray-400">/mo</span></p>
                  <ul className="text-sm text-gray-400 space-y-3 text-left">
                    <li className="flex items-center gap-2">
                      <span className="text-[#00fff2]">+</span> 5 projects
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-[#00fff2]">+</span> 500k tokens/month
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-[#00fff2]">+</span> 5 team members
                    </li>
                  </ul>
                </div>
              </div>
              <div className="bg-[#0a0a0a] border border-[#222] rounded-xl p-8 hover:border-[#333] transition-colors">
                <h3 className="text-xl font-semibold mb-2 text-white">Pro</h3>
                <p className="text-4xl font-bold mb-6 text-white">$99<span className="text-lg text-gray-400">/mo</span></p>
                <ul className="text-sm text-gray-400 space-y-3 text-left">
                  <li className="flex items-center gap-2">
                    <span className="text-[#ff00ea]">+</span> 25 projects
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#ff00ea]">+</span> 2M tokens/month
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#ff00ea]">+</span> 20 team members
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-24 border-t border-[#222]">
          <div className="container mx-auto px-4 text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-4 text-white">
              Ready to Build?
            </h2>
            <p className="text-gray-400 mb-8 max-w-xl mx-auto">
              Join thousands of builders using AI to ship software faster than ever.
            </p>
            <Link href="/register">
              <Button size="lg" className="bg-gradient-to-r from-[#00fff2] to-[#ff00ea] text-black font-semibold px-8 hover:opacity-90">
                Get Started for Free
              </Button>
            </Link>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#222] py-8">
        <div className="container mx-auto px-4 flex items-center justify-between">
          <Logo size="sm" />
          <p className="text-sm text-gray-500">
            &copy; 2026 Agent Loop. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
