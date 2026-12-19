interface ScaleSpace {
  name: string;
  participants: string[];
}

interface ScaleFloor {
  name: string;
  spaces: ScaleSpace[];
}

export function scaleRows(floors: ScaleFloor[]) {
  return floors.flatMap(floor => {
    const spaces = floor.spaces.length ? floor.spaces : [null];
    return spaces.map((space, index) => ({
      floor: floor.name,
      floorSpan: index === 0 ? spaces.length : 0,
      space,
    }));
  });
}
