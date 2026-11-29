# Apsis

Where are they now? Apsis is an open-source web app that shows deep-space missions
in a 3D solar system: pick a spacecraft and see where it is today, where it has been
and where it is going, with a short card about the mission. Planets and spacecraft
positions come from NASA JPL's [Horizons](https://ssd.jpl.nasa.gov/horizons/) system.

It aims to be fun and informative, not engineering-grade. It is a static,
installable web app (PWA) in Spanish (Argentina) and English, hosted on GitHub Pages.

An _apsis_ is one of the two extreme points of an orbit: the closest and the
farthest from the body it goes around.

**Status:** v0.9.0. Where 36 missions are and have been, from 1972 to two months
ahead, in a 3D solar system, from any angle or from straight above; search for any object or tap it, from the Sun
to a spacecraft, read its card and look through its pictures, go straight to a spacecraft's
model, and on a phone see any planet, moon, small body or spacecraft in your room, or the
whole solar system on your table, in AR. Close up: orbiters on their orbits around Jupiter, Saturn, Mercury,
Venus and Mars, 27 moons, dwarf planets, asteroids and a comet, many in their real shapes,
and the ISS, Hubble and Tiangong around Earth; the 3D camera turns with what you look at.
Next: time by events, and the future. [The plan](docs/PLAN.md) lists the milestones, and
[the decisions](docs/decisions/README.md) explain the design.
[Open it](https://ewajs.github.io/apsis/).

## Development

Node 24 ([`.nvmrc`](.nvmrc)), then:

```sh
nvm use
npm ci
npm run dev     # http://localhost:5173/apsis/
npm run check   # what every PR must pass
```

[CONTRIBUTING.md](CONTRIBUTING.md) lists every command.

## Documentation

- [PLAN.md](docs/PLAN.md): milestones and the PRs that make them up.
- [ARCHITECTURE.md](docs/ARCHITECTURE.md): how the pieces fit together.
- [Decisions](docs/decisions/README.md): why things are the way they are.
- [CONTRIBUTING.md](CONTRIBUTING.md): how we work.

## Credits

- Ephemerides: [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/), NASA/JPL-Caltech
  Solar System Dynamics group.
- Planet textures: [Solar System Scope](https://www.solarsystemscope.com/textures/),
  licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), based on
  NASA elevation and imagery data.
- Mission pictures: NASA (no copyright), ESA (CC BY-SA 3.0 IGO), ESA/Webb and
  ESA/Hubble (CC BY 4.0); each one's credit and source in `public/gallery/CREDITS.md`.

## License

Code is [MIT](LICENSE). Third-party assets keep their own licenses, listed above
and in `public/textures/CREDITS.md` and `public/gallery/CREDITS.md`.
