import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { LocationModel } from '../repositories/models/listing.models.js';

const BD_LOCATIONS: { city: string; area: string }[] = [
  { city: 'Dhaka', area: 'Dhanmondi' },
  { city: 'Dhaka', area: 'Gulshan' },
  { city: 'Dhaka', area: 'Banani' },
  { city: 'Dhaka', area: 'Uttara' },
  { city: 'Dhaka', area: 'Mirpur' },
  { city: 'Dhaka', area: 'Mohammadpur' },
  { city: 'Dhaka', area: 'Bashundhara R/A' },
  { city: 'Dhaka', area: 'Motijheel' },
  { city: 'Chattogram', area: 'GEC Circle' },
  { city: 'Chattogram', area: 'Agrabad' },
  { city: 'Chattogram', area: 'Nasirabad' },
  { city: 'Sylhet', area: 'Zindabazar' },
  { city: 'Sylhet', area: 'Amberkhana' },
  { city: 'Rajshahi', area: 'Shaheb Bazar' },
  { city: 'Khulna', area: 'Shib Bari' },
  { city: 'Barishal', area: 'Sadar Road' },
  { city: 'Rangpur', area: 'Jahaj Company More' },
  { city: 'Mymensingh', area: 'Ganginar Par' },
];

export async function seedLocations(): Promise<void> {
  for (const loc of BD_LOCATIONS) {
    await LocationModel.updateOne(
      { city: loc.city, area: loc.area },
      { $setOnInsert: { ...loc, active: true } },
      { upsert: true },
    );
  }
  logger.info({ count: BD_LOCATIONS.length }, 'Seeded BD locations');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  connectDatabase()
    .then(() => seedLocations())
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error({ err }, 'seedLocations failed');
      process.exit(1);
    });
}
