import React from 'react';

const Visualizer: React.FC = () => {
  // Create an array of 20 bars with random animation delays for a natural look
  const bars = Array.from({ length: 20 }, (_, i) => ({
    id: i,
    delay: Math.random() * 0.5,
    duration: 0.8 + Math.random() * 0.4
  }));

  return (
    <div className="w-full h-32 flex items-center justify-center gap-1.5 glass-panel rounded-xl p-4 overflow-hidden">
      {bars.map((bar) => (
        <div
          key={bar.id}
          className="w-2 bg-gradient-to-t from-cyan-500 to-purple-500 rounded-full bar-visualizer opacity-80"
          style={{
            animationDelay: `${bar.delay}s`,
            animationDuration: `${bar.duration}s`
          }}
        />
      ))}
    </div>
  );
};

export default Visualizer;
