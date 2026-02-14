import SegmentDisplay from "@/components/SegmentDisplay";

// import ExampleVideo from './[ozpages/example-video';
// import ExampleDemo from './pages/example-demo';
// import ExampleStudio from './pages/example-studio';
// import { ExampleVideoRenderer } from './pages/example-renderer';
import Studio from '../components/Studio';

export default function Home() {
  return (
    <div className="flex min-h-screen bg-white">
      <SegmentDisplay />
      <Studio/>
    </div>
  );
}
