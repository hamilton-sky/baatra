import { useEffect, useState } from 'react';
import { getCities } from '../discovery-api';
import { ListingForm, sentMessage } from '../register/ListingForm';
import { submitListing } from '../register/register-api';
import '../moderation.css';

export default function Register() {
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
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
        labelledBy="lm-register-title" cities={cities} send={submitListing}
        onSubmit={() => setDone(false)} onSent={() => setDone(true)}
      />
      <div className="lm-status" role="status">{done && sentMessage}</div>
    </main>
  );
}
