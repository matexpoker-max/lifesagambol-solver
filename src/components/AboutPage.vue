<template>
  <div class="max-w-3xl">
    <!-- Welcome -->
    <h2 class="text-2xl font-bold mb-3">Welcome to the table.</h2>

    <p class="mb-4">
      This is a free, open-source <span class="font-bold">GTO solver</span>:
      the same kind of brain the pros pay
      <span class="line-through text-gray-500">hundreds</span> <span class="font-bold">$0</span> for. It runs in your browser. No
      download, no install, no upsell. Pull up a chair.
    </p>

    <!-- The pun, briefly -->
    <p class="mb-6 text-gray-700 italic">
      "Lifes a Gambol": to <a href="https://www.merriam-webster.com/dictionary/gambol" class="link" target="_blank" rel="noopener">gambol</a> means to frolic, to skip
      around for the joy of it. We know how it sounds. The wordplay is the
      point.
    </p>

    <!-- What this thing is -->
    <h3 class="text-lg font-bold mt-6 mb-2">What you're looking at</h3>

    <p class="mb-3">
      <span class="font-bold">GTO</span> stands for Game Theory Optimal, the
      math answer to "what should I do here?" A solver computes that answer
      for postflop spots: who bets, how much, how often, with which hands.
    </p>

    <p class="mb-3">
      The engine running under the hood is real. The
      <a href="https://github.com/b-inary/wasm-postflop#comparison" class="link" target="_blank" rel="noopener">published comparison</a>
      shows it produces results essentially identical to the leading paid solvers.
      It's not a toy. It's the same math, set loose on the open web.
    </p>

    <!-- How to use it -->
    <h3 class="text-lg font-bold mt-6 mb-2">How to use it</h3>

    <ol class="ml-6 mb-4 list-decimal">
      <li class="mb-1"><span class="font-semibold">OOP Range</span>: the hands of the player who acts first after the flop</li>
      <li class="mb-1"><span class="font-semibold">IP Range</span>: the hands of the player who acts last</li>
      <li class="mb-1"><span class="font-semibold">Board</span>: pick a flop (and a turn and river if you want them)</li>
      <li class="mb-1"><span class="font-semibold">Tree Configuration</span>: the pot, the stacks, and the bet and raise sizes</li>
      <li class="mb-1"><span class="font-semibold">Run Solver</span>: build the tree and let it cook</li>
      <li><span class="font-semibold">Results</span>: explore the strategy</li>
    </ol>

    <p class="mb-4 text-gray-700">
      If that list made you tired, fair. A solver is a cockpit: once you've
      flown one a few times, the buttons make sense. The
      <a href="/gto-solver#guide" target="_top" class="link">GTO Solver page</a>
      has a full walkthrough with pictures. Read it before you taxi out.
    </p>

    <!-- AGPL disclosure - REQUIRED, do not remove -->
    <h3 class="text-lg font-bold mt-6 mb-2">Credit & source code</h3>

    <p class="mb-3">
      The solver engine here is
      <a href="https://github.com/b-inary/wasm-postflop" class="link font-semibold" target="_blank" rel="noopener">wasm-postflop</a>
      by Wataru Inariba, released under the
      <a href="https://www.gnu.org/licenses/agpl-3.0.html" class="link" target="_blank" rel="noopener">AGPL-3.0 license</a>.
      We changed the wrapping (branding, look, wording and navigation), but the
      math is his work, and it's brilliant.
    </p>

    <p class="mb-3">
      Per the AGPL, the complete source for our modified version is publicly
      available:
      <a
        href="https://github.com/matexpoker-max/lifesagambol-solver"
        class="link font-semibold"
        target="_blank"
        rel="noopener"
        >View source on GitHub</a>.
      If you run the code, you can read the code. That's the deal.
    </p>

    <!-- Limitations -->
    <h3 class="text-lg font-bold mt-6 mb-2">Things to know</h3>

    <ul class="ml-6 mb-4 list-disc text-gray-700">
      <li class="mb-1">
        <span class="font-semibold">Speed</span>: on the GTO Solver page the
        solver runs on one thread. Opened in its own window it can use several
        in Chrome, Edge and Firefox, which is much faster. Safari always uses
        one. The status line under Build New Tree shows how many it got.
      </li>
      <li class="mb-1">
        <span class="font-semibold">Memory</span>: a solve can use up to 3.9GB.
        That's the 4GB WebAssembly limit, not ours. Most reasonable spots fit
        comfortably underneath it.
      </li>
      <li>
        <span class="font-semibold">Screen size</span>: the screens are dense
        and wide. A computer or tablet works best.
      </li>
    </ul>

    <p class="mt-8 text-sm text-gray-500 italic">
      If something's broken or confusing, the comedy was probably ours. Let us know.
    </p>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { InformationCircleIcon } from "@heroicons/vue/20/solid";

export default defineComponent({
  components: { InformationCircleIcon },
});
</script>

<style scoped>
.link {
  @apply text-blue-600 hover:underline;
}
</style>
