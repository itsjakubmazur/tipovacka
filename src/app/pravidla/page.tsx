import Link from "next/link";
import { BackLink } from "@/components/ui/back-link";
import {
  Trophy,
  Star,
  Target,
  Crown,
  Swords,
  Wallet,
  CalendarClock,
  HelpCircle,
} from "lucide-react";

export const metadata = { title: "Jak se hraje" };

function Card({
  icon,
  title,
  id,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mat-surface flex flex-col gap-2 rounded-xl border p-4">
      <h2 className="display-type flex items-center gap-2 text-2xl leading-tight">
        <span className="text-yellow-700 dark:text-accent">{icon}</span>
        {title}
      </h2>
      <div className="flex flex-col gap-2 text-sm text-neutral-600 dark:text-neutral-300">{children}</div>
    </section>
  );
}

function Pts({ n }: { n: number }) {
  return (
    <span className="inline-flex min-w-6 items-center justify-center bg-accent px-1.5 text-sm font-bold text-black tabular-nums">
      +{n}
    </span>
  );
}

export default function RulesPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
      <div>
        <BackLink href="/events">Zpět na galavečery</BackLink>
        <h1 className="display-type mt-1 text-4xl leading-tight">Jak se hraje</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Tipuješ výsledky zápasů galavečerů OKTAGON a soupeříš s partou o body i o startovné.
          Tady je všechno, co potřebuješ vědět.
        </p>
      </div>

      <Card icon={<Swords className="size-5" />} title="Co se u každého zápasu tipuje">
        <p>U každého zápasu na kartě určuješ tři věci:</p>
        <ul className="ml-4 list-disc space-y-1">
          <li>
            <strong>Vítěze</strong> — kdo zápas vyhraje.
          </li>
          <li>
            <strong>Způsob ukončení</strong> — KO/TKO, submise, nebo rozhodnutím.
          </li>
          <li>
            <strong>Kolo</strong> — ve kterém kole to skončí (u rozhodnutí kolo neřešíš).
          </li>
        </ul>
        <p className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
          Tip se uloží, až vyplníš vítěze i způsob (a kolo, pokud nejde o rozhodnutí). Samotný vítěz bez
          zbytku se neuloží — hlídá tě u toho žlutá hláška.
        </p>
      </Card>

      <Card id="body" icon={<Target className="size-5" />} title="Kolik je za co bodů">
        <ul className="flex flex-col gap-1.5">
          <li className="flex items-center gap-2">
            <Pts n={1} /> správný vítěz
          </li>
          <li className="flex items-center gap-2">
            <Pts n={1} /> správný způsob ukončení
          </li>
          <li className="flex items-center gap-2">
            <Pts n={1} /> správné kolo (nebo rozhodnutí bez kola)
          </li>
        </ul>
        <p>
          Za jeden zápas můžeš dostat maximálně <strong>3 body</strong>. Body se počítají jen tehdy,
          když trefíš vítěze — bez správného vítěze je celý zápas za nula.
        </p>
      </Card>

      <Card icon={<Star className="size-5" />} title="Jistotka (×2)">
        <p>
          U jednoho zápasu na galavečer si můžeš dát <strong>jistotku</strong> — hvězdičku na zápas, kde
          si nejvíc věříš. Body z toho zápasu se ti pak počítají <strong>dvakrát</strong>. Dá se přehodit,
          dokud se tipy nezamknou.
        </p>
      </Card>

      <Card icon={<Trophy className="size-5" />} title="Bonusy">
        <p className="flex items-start gap-2">
          <Pts n={2} />
          <span>
            <strong>Zápas večera</strong> (Fight of the Night): tipni, který vyhlásí jako nejlepší.
          </span>
        </p>
        <p className="flex items-start gap-2">
          <Pts n={5} />
          <span>
            <strong>Perfektní karta</strong> — když trefíš vítěze úplně všech zápasů na kartě (stačí
            jeden špatně a bonus propadá).
          </span>
        </p>
      </Card>

      <Card icon={<CalendarClock className="size-5" />} title="Uzávěrka">
        <p>
          Tipy jdou zadávat a měnit až do <strong>uzávěrky</strong> — obvykle těsně před startem
          galavečera. Když zrovna nemáš signál, tip počká v telefonu a odešle se sám, ale musí to
          stihnout do uzávěrky. Po zámku už se nedá nic upravit a začíná se bodovat zápas po zápasu, jak přicházejí
          výsledky.
        </p>
      </Card>

      <Card icon={<Crown className="size-5" />} title="Žebříček a pořadí">
        <p>
          Body se sčítají za celý galavečer i za celou sezónu, do sezóny navíc bonus za souboje. Když mají dva stejně bodů, rozhoduje kdo
          trefil víc vítězů, pak kdo měl perfektní kartu, a nakonec kdo tipoval dřív.
        </p>
        <p>
          Můžeš si taky založit <strong>privátní skupinu</strong> a měřit se jen s vybranou partou.
        </p>
      </Card>

      <Card id="pas" icon={<Trophy className="size-5" />} title="Pás šampiona">
        <p>
          Pásy jsou dva. <strong>Skutečný pás</strong> dostane šampion celé sezóny.
        </p>
        <p>
          <strong>Virtuální pás</strong> v appce začíná u vítěze sezóny 2026 a od té doby si ho bere <strong>vítěz každého
          galavečera</strong>. Když vyhraje jeho držitel, připíše si obhajobu.
        </p>
        <p>
          Držitele poznáš podle pásu u přezdívky. Kdo galavečer vynechá, může o pás přijít taky.
        </p>
      </Card>

      <Card id="souboje" icon={<Swords className="size-5" />} title="Souboje jeden na jednoho">
        <p>
          Na každý galavečer dostaneš <strong>jednoho soupeře</strong>. Losuje se hned po uzávěrce
          mezi těmi, kdo natipovali, a tak, abyste se co nejmíň opakovali.
        </p>
        <p>
          Kdo dá víc bodů, bere <strong>2 bonusové body do sezóny</strong>, za remízu má každý 1. Při
          lichém počtu hraje jeden proti průměru celé party.
        </p>
        <p>
          Pořadí galavečera, startovné ani virtuální pás souboje nemění. Kdo jich vyhrál nejvíc, ukáže
          tabulka soubojů v žebříčku.
        </p>
      </Card>

      <Card icon={<Wallet className="size-5" />} title="Startovné">
        <p>
          Startovné se <strong>platí předem</strong>. U galavečera najdeš částku a QR
          platbu, pošleš peníze pokladníkovi, odklikneš to a tipování se ti odemkne. Bez startovného se
          na kartu můžeš jen dívat.
        </p>
        <p>
          Kdo skončí v žebříčku toho večera první, <strong>bere celý bank</strong>. Pošle mu ho pokladník,
          tak si v profilu vyplň číslo účtu. Když tvoje platba nedorazí, tipy se nepočítají. Appka sama
          žádné peníze nedrží ani neposílá.
        </p>
      </Card>

      <Card icon={<HelpCircle className="size-5" />} title="Ještě něco nejasného?">
        <p>Napiš do <Link href="/kecarna" className="font-semibold underline underline-offset-4">kecárny</Link>, někdo z party poradí.</p>
      </Card>
    </div>
  );
}
