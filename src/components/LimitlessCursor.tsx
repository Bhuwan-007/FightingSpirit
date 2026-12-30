"use client";

import { useEffect } from "react";

export default function LimitlessCursor() {
  useEffect(() => {
    // Start the trail in the center of the screen
    const coords = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const circles: { el: HTMLDivElement; x: number; y: number }[] = [];
    const numCircles = 20; // Length of the tail

    // Create the HTML elements for the tail dynamically
    for (let i = 0; i < numCircles; i++) {
      const el = document.createElement("div");
      
      // Styling the cursed energy aesthetic
      el.className = "pointer-events-none fixed top-0 left-0 z-[9999]";
      el.style.borderRadius = "50%";
      
      // The tail tapers off: starts at 14px, shrinks down to 2px
      const size = 14 - (i * 0.6); 
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      
      // The very tip of the cursor gets a tiny white core
      if (i < 2) el.style.border = "1px solid rgba(255, 255, 255, 0.4)";

      document.body.appendChild(el);
      circles.push({ el, x: coords.x, y: coords.y });
    }

    let isPurpleActive = false;

    // Update coordinates strictly on mouse movement
    const onMouseMove = (e: MouseEvent) => {
      coords.x = e.clientX;
      coords.y = e.clientY;
    };
    window.addEventListener("mousemove", onMouseMove);

    const triggerPurpleShockwave = (x: number, y: number) => {
      const shockwave = document.createElement("div");
      shockwave.style.position = "fixed";
      shockwave.style.left = `${x}px`;
      shockwave.style.top = `${y}px`;
      shockwave.style.width = "20px";
      shockwave.style.height = "20px";
      shockwave.style.borderRadius = "50%";
      shockwave.style.backgroundColor = "transparent";
      shockwave.style.border = "6px solid #800080";
      shockwave.style.boxShadow = "0 0 30px #800080, inset 0 0 30px #800080";
      shockwave.style.transform = "translate(-50%, -50%) scale(1)";
      shockwave.style.pointerEvents = "none";
      shockwave.style.zIndex = "9998";
      shockwave.style.transition = "transform 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.5s ease-out";
      
      document.body.appendChild(shockwave);
      
      requestAnimationFrame(() => {
        shockwave.style.transform = "translate(-50%, -50%) scale(30)";
        shockwave.style.opacity = "0";
      });

      setTimeout(() => {
        if (document.body.contains(shockwave)) {
          document.body.removeChild(shockwave);
        }
      }, 500);
    };

    // High-performance animation loop (Bypasses React entirely)
    let animationFrame: number;
    const animate = () => {
      let x = coords.x;
      let y = coords.y;

      const width = window.innerWidth;
      const ratio = coords.x / width;
      let r = 220, g = 0, b = 0; // Crimson Red by default

      if (ratio < 0.45) {
        // Crimson Red
        r = 220; g = 20; b = 60;
        isPurpleActive = false;
      } else if (ratio > 0.55) {
        // Azure Blue
        r = 0; g = 127; b = 255;
        isPurpleActive = false;
      } else {
        // Hollow Purple
        r = 128; g = 0; b = 128;
        if (!isPurpleActive) {
          isPurpleActive = true;
          triggerPurpleShockwave(coords.x, coords.y);
        }
      }

      circles.forEach((circle, index) => {
        // Move the physical element
        circle.el.style.transform = `translate(calc(${circle.x}px - 50%), calc(${circle.y}px - 50%))`;
        
        // Color transition logic (Red/Blue/Purple) based on position
        circle.el.style.backgroundColor = `rgba(${r}, ${g}, ${b}, ${1 - index / numCircles})`;
        circle.el.style.boxShadow = `0 0 ${12 - index * 0.4}px 2px rgba(${r}, ${g}, ${b}, ${1 - index/numCircles})`;

        // The physics: Each circle chases the one in front of it with a slight delay (0.3)
        circle.x += (x - circle.x) * 0.3;
        circle.y += (y - circle.y) * 0.3;

        // Pass the coordinates down the chain
        x = circle.x;
        y = circle.y;
      });

      animationFrame = requestAnimationFrame(animate);
    };
    animate();

    // Cleanup when leaving the page
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      cancelAnimationFrame(animationFrame);
      circles.forEach(circle => circle.el.remove());
    };
  }, []);

  return null;
}
