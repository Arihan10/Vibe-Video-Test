'use client';

import type { CaptionProperties } from '@/lib/types';

interface CaptionOverlayProps {
  caption: CaptionProperties;
  progress: number; // 0-1, how far through the effect duration
  duration: number; // Total duration of the caption in seconds
}

export default function CaptionOverlay({ caption, progress, duration }: CaptionOverlayProps) {
  const { text, words, fontSize, fontFamily, fontWeight, color, highlightColor, backgroundColor, padding, borderRadius, position, alignment, animation, shadow } = caption;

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
    backgroundColor,
    padding: `${padding}px`,
    borderRadius: `${borderRadius}px`,
    textAlign: alignment,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    maxWidth: '90%',
    lineHeight: 1.2,
  };

  if (shadow?.enabled) {
    textStyle.textShadow = `${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blur}px ${shadow.color}`;
  }

  // Calculate time relative to caption start (0-1 progress to seconds)
  const relativeTime = progress * duration;

  // Render with word highlighting if words array is provided
  const renderText = () => {
    if (!words || words.length === 0) {
      return <span style={{ color }}>{text}</span>;
    }

    // Find current word index based on relative time
    let currentWordIndex = -1;
    for (let i = 0; i < words.length; i++) {
      if (relativeTime >= words[i].start && relativeTime < words[i].end) {
        currentWordIndex = i;
        break;
      }
    }

    // Render each word with appropriate color
    return (
      <>
        {words.map((word, index) => {
          const isActive = index === currentWordIndex;
          const wordColor = isActive ? (highlightColor || '#FFD700') : color;

          return (
            <span
              key={index}
              style={{
                color: wordColor,
                transition: 'color 0.1s ease',
              }}
            >
              {word.text}{index < words.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </>
    );
  };

  return (
    <div style={containerStyle}>
      <div style={textStyle}>
        {renderText()}
      </div>
    </div>
  );
}
