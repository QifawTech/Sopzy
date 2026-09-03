import { useEffect, useRef, useState } from "react";
import { Store, ListOrdered, Rocket } from "lucide-react";

const steps = [
  {
    number: "1",
    icon: <Store size={24} />,
    title: "Create your store",
    description: "Sign up and set up your store profile with your business details, logo, and admin credentials.",
  },
  {
    number: "2",
    icon: <ListOrdered size={24} />,
    title: "Setup your menu",
    description: "Add categories and menu items with prices. Organize your catalog the way your customers expect.",
  },
  {
    number: "3",
    icon: <Rocket size={24} />,
    title: "Go live",
    description: "Create orders from your POS and share your unique QR code to receive online orders.",
  },
];

export function HowItWorksSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="how-it-works" className="py-20 bg-muted-bg overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-coral mb-3">How It Works</p>
          <h2 className="text-3xl font-bold text-heading">
            Up and Running in 3 Steps
          </h2>
          <p className="mt-4 text-subtle max-w-2xl mx-auto">
            Get your store up and running in minutes
          </p>
        </div>

        <div ref={sectionRef} className="relative grid grid-cols-1 md:grid-cols-3 gap-8">
          <div
            className="hidden md:block pointer-events-none absolute top-7 left-[16.66%] right-[16.66%] h-0.5 bg-gradient-to-r from-coral via-coral/40 to-coral origin-left transition-transform duration-1000 ease-out"
            style={{ transform: visible ? "scaleX(1)" : "scaleX(0)", transitionDelay: "300ms" }}
          />

          {steps.map((step, i) => (
            <div
              key={step.number}
              className="group relative text-center transition-all duration-700 ease-out"
              style={{
                opacity: visible ? 1 : 0,
                transform: visible ? "translateY(0)" : "translateY(24px)",
                transitionDelay: `${i * 150}ms`,
              }}
            >
              <div className="w-14 h-14 bg-coral text-white rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-6 shadow-lg shadow-coral/30 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                {step.number}
              </div>
              <div className="w-12 h-12 bg-white rounded-lg flex items-center justify-center text-heading mx-auto mb-4 shadow-sm transition-all duration-300 group-hover:shadow-md group-hover:-translate-y-1 group-hover:text-coral">
                {step.icon}
              </div>
              <h3 className="text-lg font-semibold text-heading mb-2 transition-colors duration-300 group-hover:text-coral">{step.title}</h3>
              <p className="text-sm text-subtle leading-relaxed max-w-xs mx-auto">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
