/**
 * self owned initial timeline seed.
 *
 * Note: `components/Studio.tsx` is a client component, so anything exported here
 * will be bundled and visible in the browser. Do not put secrets here.
 */

export interface TimelineData {
  tracks: Track[];
  version: number;
}

export interface Track {
  type: string;
  id: string;
  name: string;
  elements: Element[];
}

export interface Element {
  id: string;
  trackId: string;
  name: string;
  type: string;
  s: number; // start time
  e: number; // end time
  props: {
    text?: string;
    fill?: string;
    [key: string]: any;
  };
}

export const INITIAL_TIMELINE_DATA: TimelineData = {
  tracks: [
    {
      type: "element", // Corresponds to: ??
      id: "t-sample",
      name: "sample", // name vs id - is name visible from frontend
      elements: [
        {
          id: "e-sample", 
          trackId: "t-sample",
          name: "sample",
          type: "text",
          s: 0, // start
          e: 5, // end
          props: { // what are the props?
            text: "Hello Andrew Denger",
            fill: "#FFFFFF", // how to make this actual video?
          },
        },
        {
          id: "e-sample2", 
          trackId: "t-sample",
          name: "sample",
          type: "text",
          s: 0, // start
          e: 5, // end
          props: { // what are the props?
            text: "Hello Kenny Wu",
            fill: "#FFFFFF", // how to make this actual video?
          },
        },
      ],
    },
  ],
  version: 1,
};

