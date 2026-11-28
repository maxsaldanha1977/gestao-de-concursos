const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function backfillBuildings() {
  const units = await prisma.venue.findMany({
    include: { floors: { where: { buildingId: null } } },
  });

  for (const unit of units) {
    if (!unit.floors.length) continue;
    let building = await prisma.building.findFirst({ where: { venueId: unit.id } });
    if (!building) {
      building = await prisma.building.create({
        data: { venueId: unit.id, name: 'Prédio A' },
      });
    }
    await prisma.floor.updateMany({
      where: { venueId: unit.id, buildingId: null },
      data: { buildingId: building.id },
    });
  }
}

async function backfillSectors() {
  const floors = await prisma.floor.findMany({
    where: { spaces: { some: { sectorId: null } } },
    include: { spaces: { where: { sectorId: null } }, sectors: true },
  });

  for (const floor of floors) {
    let sector = floor.sectors.find((item) => item.name === 'Área geral');
    if (!sector) {
      sector = await prisma.sector.create({ data: { floorId: floor.id, name: 'Área geral' } });
    }
    await prisma.space.updateMany({
      where: { floorId: floor.id, sectorId: null },
      data: { sectorId: sector.id },
    });
  }
}

async function main() {
  await backfillBuildings();
  await backfillSectors();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
