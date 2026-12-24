/** The drawings of the workflow agents course that are not tied to one deck. */

// Session 1
export const FOUR_PEOPLE = `<svg viewBox="0 0 360 416" width="360" role="img" aria-label="One refund desk case seen by four people, top to bottom: the customer, the agent, the approver and the supervisor. Only some cases go from the agent to the approver. The builder set up the desk before it ran.">
<rect class="part" x="2" y="2" width="356" height="58"/><text x="180" y="24" text-anchor="middle">Customer</text><text x="180" y="48" text-anchor="middle">writes in; an answer or a person</text>
<line class="line" x1="180" y1="60" x2="180" y2="74"/><polygon points="174,72 186,72 180,80"/>
<rect class="part on" x="2" y="80" width="356" height="82"/><text x="180" y="102" text-anchor="middle">Agent</text><text x="180" y="126" text-anchor="middle">reads, checks policy, drafts,</text><text x="180" y="150" text-anchor="middle">asks for refund</text>
<line class="line" x1="180" y1="162" x2="180" y2="188"/><polygon points="174,186 186,186 180,194"/><text x="192" y="182">some cases</text>
<rect class="part" x="2" y="194" width="356" height="58"/><text x="180" y="216" text-anchor="middle">Approver</text><text x="180" y="240" text-anchor="middle">one card: approve, edit, reject</text>
<rect class="part" x="2" y="272" width="356" height="82"/><text x="180" y="294" text-anchor="middle">Supervisor</text><text x="180" y="318" text-anchor="middle">reads samples, fixes policy,</text><text x="180" y="342" text-anchor="middle">turns the dial</text>
<text x="180" y="382" text-anchor="middle">Builder: wrote the policy,</text><text x="180" y="406" text-anchor="middle">tools and gate beforehand</text>
</svg>`;

// Session 2
export const ONE_AGENT_STEP = `<svg viewBox="0 0 360 384" width="360" role="img" aria-label="A workflow with one agent step inside, top to bottom: a trigger, load case in fixed code, the agent step, a policy gate and a commit in fixed code. The agent step uses read tools. The gate can send a case to a person.">
<rect class="part" x="2" y="2" width="200" height="58"/><text x="102" y="24" text-anchor="middle">Trigger</text><text x="102" y="48" text-anchor="middle">new ticket</text>
<line class="line" x1="102" y1="60" x2="102" y2="76"/><polygon points="96,74 108,74 102,82"/>
<rect class="part" x="2" y="82" width="200" height="58"/><text x="102" y="104" text-anchor="middle">Load case</text><text x="102" y="128" text-anchor="middle">fixed code</text>
<line class="line" x1="102" y1="140" x2="102" y2="156"/><polygon points="96,154 108,154 102,162"/>
<rect class="part on" x="2" y="162" width="200" height="58"/><text x="102" y="184" text-anchor="middle">Agent step</text><text x="102" y="208" text-anchor="middle">model picks tools</text>
<line class="line" x1="202" y1="191" x2="222" y2="191"/><polygon points="220,185 220,197 228,191"/>
<rect class="part" x="228" y="162" width="130" height="58"/><text x="293" y="184" text-anchor="middle">Read tools</text><text x="293" y="208" text-anchor="middle">order, policy</text>
<line class="line" x1="102" y1="220" x2="102" y2="236"/><polygon points="96,234 108,234 102,242"/>
<rect class="part" x="2" y="242" width="200" height="58"/><text x="102" y="264" text-anchor="middle">Gate</text><text x="102" y="288" text-anchor="middle">policy</text>
<line class="line" x1="202" y1="271" x2="222" y2="271"/><polygon points="220,265 220,277 228,271"/>
<rect class="part" x="228" y="242" width="130" height="58"/><text x="293" y="264" text-anchor="middle">Person</text><text x="293" y="288" text-anchor="middle">if needed</text>
<line class="line" x1="102" y1="300" x2="102" y2="316"/><polygon points="96,314 108,314 102,322"/>
<rect class="part" x="2" y="322" width="200" height="58"/><text x="102" y="344" text-anchor="middle">Commit</text><text x="102" y="368" text-anchor="middle">fixed code</text>
</svg>`;
