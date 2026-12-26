import { orderMoods } from './moods.ts';
import { startPace } from './pace.ts';
import { startTour } from './tour.ts';

startTour();
orderMoods(new Date());
startPace();
