import { Check, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { avatars, characters } from './office/avatars';
import { Button } from './ui/Button';

type Avatar = typeof avatars[number];

export function Portrait({ avatar }: { avatar: Avatar }) {
  return <img className="agent-portrait" src={`/avatars/${avatar.id}.webp`} alt={avatar.name} draggable={false} />;
}

export function AvatarPicker({ value, onChange }: { value: Avatar; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const outfits = avatars.filter(avatar => avatar.style === value.style);
  return <div className="avatar-picker">
    <div className="avatar-preview">
      <Portrait avatar={value} />
      <strong>{value.name}</strong>
      <Button aria-expanded={open} onClick={() => setOpen(!open)}>Choose avatar <ChevronDown size={14} aria-hidden /></Button>
    </div>
    {open && <>
      <div className="avatar-grid" role="group" aria-label="Characters">
        {characters.map(character => {
          const selected = value.style === character.style;
          const avatar = selected ? value : character;
          return <button key={character.id} type="button" aria-label={avatar.name} aria-pressed={selected} onClick={() => onChange(avatar.id)}>
            <img className="avatar-figure" src={`/avatars/full/${avatar.id}.webp`} alt={avatar.name} draggable={false} />{avatar.name}
            {selected && <Check size={14} aria-hidden />}
          </button>;
        })}
      </div>
      <fieldset><legend>Outfit color · {value.color}</legend>
        <div className="avatar-grid outfits">{outfits.map(avatar => <button key={avatar.id} type="button"
          aria-label={avatar.color} title={avatar.color} aria-pressed={value.id === avatar.id} onClick={() => onChange(avatar.id)}>
          <Portrait avatar={avatar} />
          {value.id === avatar.id && <Check size={14} aria-hidden />}
        </button>)}</div>
      </fieldset>
    </>}
  </div>;
}
