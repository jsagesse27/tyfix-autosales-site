import { getCachedVehicles } from '@/lib/cache';
import VehicleCard from '@/components/public/VehicleCard';

interface SimilarVehiclesProps {
  currentVehicleId: string;
  bodyType: string;
  price: number;
  make: string;
}

/**
 * "Similar Vehicles You Might Like" section for VDPs.
 * Up to 4 cars: body type + price within $500 first, then same make, then any.
 * Picked from the cached lot so the cards carry their labels.
 */
export default async function SimilarVehicles({
  currentVehicleId,
  bodyType,
  price,
  make,
}: SimilarVehiclesProps) {
  const others = (await getCachedVehicles()).filter((v) => v.id !== currentVehicleId);
  const vehicles = [
    ...others.filter((v) => v.body_type === bodyType && Math.abs(v.price - price) <= 500),
    ...others.filter((v) => v.make === make),
    ...others,
  ].filter((v, i, all) => all.findIndex((w) => w.id === v.id) === i);

  if (vehicles.length === 0) return null;

  return (
    <section className="mt-16 pt-12 border-t border-gray-100">
      <h2 className="text-2xl font-black text-gray-900 mb-8">
        Similar Vehicles You Might Like
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {vehicles.slice(0, 4).map((vehicle) => (
          <VehicleCard
            key={vehicle.id}
            vehicle={vehicle}
            autoCarousel={false}
          />
        ))}
      </div>
    </section>
  );
}
