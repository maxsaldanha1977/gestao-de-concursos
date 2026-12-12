export const spaceTypeValues = ["SALA", "CORREDOR", "BANHEIRO", "SALA_COORDENACAO"] as const;

export type SpaceTypeValue = (typeof spaceTypeValues)[number];

export const coordinatorFunctionSpaceTypeValues = [...spaceTypeValues, "ANDAR"] as const;

export type CoordinatorFunctionSpaceTypeValue = (typeof coordinatorFunctionSpaceTypeValues)[number];

export type AssistantFloorSelection = { floorIds: string[]; allFloors: boolean };

export type RoomStudentCounts = {
  studentCapacity: number;
  studentsPresent: number;
  studentsAbsent: number;
  studentsIncluded: number;
  studentsTransferred: number;
};

export const defaultCoordinatorFunctions: {
  name: string;
  spaceType: CoordinatorFunctionSpaceTypeValue;
}[] = [
  { name: "Fiscal de Sala", spaceType: "SALA" },
  { name: "Chefe de Sala", spaceType: "SALA" },
  { name: "Fiscal de prova", spaceType: "SALA" },
  { name: "Aplicador de prova", spaceType: "SALA" },
  { name: "Fiscal Volante", spaceType: "CORREDOR" },
  { name: "Fiscal de Banheiro", spaceType: "BANHEIRO" },
  { name: "Fiscal ledor", spaceType: "SALA" },
  { name: "Fiscal transcritor", spaceType: "SALA" },
  { name: "Técnico de informática", spaceType: "SALA" },
];
