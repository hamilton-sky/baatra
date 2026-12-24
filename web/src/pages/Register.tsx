import { useEffect, useState } from 'react';
import type { City } from '../../../shared/discovery';
import { getCities } from '../discovery-api';
import { ListingForm, success } from '../register/ListingForm';
import { submitListing } from '../register/register-api';
import '../moderation.css';

export default function Register() {
  const [cities, setCities] = useState<City[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getCities(controller.signal).then(setCities, () => {});
    return () => controller.abort();
  }, []);

  return (
    <main className="lm-page" dir="rtl">
      <h1 className="lm-title" id="lm-register-title">רישום עסק</h1>
      <ListingForm
        titleId="lm-register-title" cities={cities} send={data => submitListing(data)}
        onStart={() => setDone(false)} onSent={() => setDone(true)}
      />
      <div className="lm-status" role="status">{done && success}</div>
    </main>
  );
}
