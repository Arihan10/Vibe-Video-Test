/**
 * self owned initial timeline seed.
 *
 * Note: `components/Studio.tsx` is a client component, so anything exported here
 * will be bundled and visible in the browser. Do not put secrets here.
 */

export type TimelineData = typeof import("@twick/timeline").INITIAL_TIMELINE_DATA;

export const INITIAL_TIMELINE_DATA: TimelineData = {
  tracks: [
    {
      type: "element",
      id: "t-sample",
      name: "sample",
      elements: [
        {
          id: "e-sample",
          trackId: "t-sample",
          name: "sample",
          type: "text",
          s: 0,
          e: 5,
          props: {
            text: "Hello Andrew Denger",
            fill: "#FFFFFF",
          },
        },
      ],
    },
  ],
  version: 1,
};

