import { Card, Notice, Title } from '@ride/ui';
import { Link } from 'react-router';

const ANSWERS = [
  ['My driver does not come', 'Follow the car on the map of your ride. If the wait is too long, cancel there. You see first whether it costs something.'],
  ['My payment did not work', 'Open the ride and pay again. If the bank already took the money, we find it and never charge you twice.'],
  ['I was charged for cancelling', 'Cancelling is free until shortly after a driver accepts. After that the driver is already on the way, so there is a fee.'],
  ['What is the start code for?', 'It makes sure that you get into the right car. Check the number plate, then tell your driver the code.'],
] as const;

export function HelpPage() {
  return (
    <>
      <Title>Help</Title>
      <Notice kind="warn">Are you in danger? Call <a href="tel:112" className="font-semibold underline">112</a> now.</Notice>
      <Card title="Common questions">
        {ANSWERS.map(([question, answer]) => (
          <details key={question} className="border-t border-line py-3 first-of-type:border-0">
            <summary className="font-medium">{question}</summary>
            <p className="mt-2">{answer}</p>
          </details>
        ))}
      </Card>
      <p>Is it about one ride? <Link to="/rides" className="font-medium text-accent underline">Find it in your rides</Link>, with its receipt and payment.</p>
    </>
  );
}
