'use client';

import type { CaptionProperties } from '@/lib/types';

interface CaptionOverlayProps {
  caption: CaptionProperties;
  progress: number; // 0-1, how far through the effect duration
}

export default function CaptionOverlay({ caption, progress }: CaptionOverlayProps) {
  const { text, fontSize, fontFamily, fontWeight, color, backgroundColor, padding, borderRadius, position, alignment, animation, shadow } = caption;

  // Calculate animation states
  const isAnimatingIn = progress < (animation.inDuration || 0);
  const isAnimatingOut = progress > (1 - (animation.outDuration || 0));

  const getAnimationStyle = (): React.CSSProperties => {
    const baseStyle: React.CSSProperties = {};

    // In animation
    if (isAnimatingIn && animation.in !== 'none') {
      const inProgress = progress / (animation.inDuration || 0.2);

      switch (animation.in) {
        case 'fade':
          baseStyle.opacity = inProgress;
          break;
        case 'slideUp':
          baseStyle.transform = `translateY(${(1 - inProgress) * 50}px)`;
          baseStyle.opacity = inProgress;
          break;
        case 'slideDown':
          baseStyle.transform = `translateY(${(inProgress - 1) * 50}px)`;
          baseStyle.opacity = inProgress;
          break;
        case 'scale':
          baseStyle.transform = `scale(${inProgress})`;
          baseStyle.opacity = inProgress;
          break;
        case 'bounce':
          const bounce = Math.sin(inProgress * Math.PI);
          baseStyle.transform = `translateY(${-bounce * 20}px)`;
          baseStyle.opacity = inProgress;
          break;
      }
    }
    // Out animation
    else if (isAnimatingOut && animation.out !== 'none') {
      const outProgress = (progress - (1 - (animation.outDuration || 0.2))) / (animation.outDuration || 0.2);

      switch (animation.out) {
        case 'fade':
          baseStyle.opacity = 1 - outProgress;
          break;
        case 'slideUp':
          baseStyle.transform = `translateY(${-outProgress * 50}px)`;
          baseStyle.opacity = 1 - outProgress;
          break;
        case 'slideDown':
          baseStyle.transform = `translateY(${outProgress * 50}px)`;
          baseStyle.opacity = 1 - outProgress;
          break;
        case 'scale':
          baseStyle.transform = `scale(${1 - outProgress})`;
          baseStyle.opacity = 1 - outProgress;
          break;
      }
    }

    return baseStyle;
  };

  const containerStyle: React.CSSProperties = {
    position: 'absolute',
    left: `${position.x}%`,
    top: `${position.y}%`,
    transform: 'translate(-50%, -50%)',
    ...getAnimationStyle(),
  };

  const textStyle: React.CSSProperties = {
    fontSize: `${fontSize}px`,
    fontFamily,
    fontWeight,
    color,
    backgroundColor,
    padding: `${padding}px`,
    borderRadius: `${borderRadius}px`,
    textAlign: alignment,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    maxWidth: '90vw',
  };

  if (shadow?.enabled) {
    textStyle.textShadow = `${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blur}px ${shadow.color}`;
  }

  return (
    <div style={containerStyle}>
      <div style={textStyle}>
        {text}
      </div>
    </div>
  );
}
