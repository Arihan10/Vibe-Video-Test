# Run on dev
```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

# Working with Twick SDK:

Example format that our timeline takes: (see /lib/data.ts)
```js
const INITIAL_TIMELINE_DATA: TimelineData = {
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

```