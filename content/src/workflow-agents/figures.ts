/** The drawings of the workflow agents course that are not tied to one deck. */

// Session 1
export const FOUR_PEOPLE = `<svg viewBox="0 0 360 470" width="360" role="img" aria-label="One refund desk case seen by four people, top to bottom: the customer, the agent, the approver and the supervisor, each joined to the next by an arrow. Under them, apart: the builder wrote the policy, the tools and the gate before any of this ran.">
<rect class="part" x="2" y="2" width="356" height="82"/><text x="180" y="24" text-anchor="middle">Customer</text><text x="180" y="48" text-anchor="middle">Writes in</text><text x="180" y="72" text-anchor="middle">Gets an answer or a person</text>
<line class="line" x1="180" y1="84" x2="180" y2="94"/><polygon points="174,92 186,92 180,100"/>
<rect class="part on" x="2" y="100" width="356" height="82"/><text x="180" y="122" text-anchor="middle">Agent</text><text x="180" y="146" text-anchor="middle">Reads, checks policy, drafts,</text><text x="180" y="170" text-anchor="middle">asks for refund</text>
<line class="line" x1="180" y1="182" x2="180" y2="192"/><polygon points="174,190 186,190 180,198"/>
<rect class="part" x="2" y="198" width="356" height="82"/><text x="180" y="220" text-anchor="middle">Approver</text><text x="180" y="244" text-anchor="middle">Sees one card</text><text x="180" y="268" text-anchor="middle">Approve, edit or reject</text>
<line class="line" x1="180" y1="280" x2="180" y2="290"/><polygon points="174,288 186,288 180,296"/>
<rect class="part" x="2" y="296" width="356" height="106"/><text x="180" y="318" text-anchor="middle">Supervisor</text><text x="180" y="342" text-anchor="middle">Reads samples</text><text x="180" y="366" text-anchor="middle">Fixes policy</text><text x="180" y="390" text-anchor="middle">Turns the dial</text>
<rect class="part" x="2" y="410" width="356" height="58"/><text x="180" y="432" text-anchor="middle">Builder: wrote the policy, the tools</text><text x="180" y="456" text-anchor="middle">and the gate before any of this ran</text>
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

// Session 9
export const EIGHT_BOXES = `<svg viewBox="0 0 360 478" width="360" role="img" aria-label="Reference architecture in eight boxes. Arrows go from 1 Triggers to 2 Orchestration, from 2 Orchestration to 7 Human inbox and to 3 Agent runtime, from 3 Agent runtime to 4 Tool gateway, and from 4 Tool gateway to 5 Sandbox and to Systems of record. 6 Identity and policy and 8 Observability and evals run across the bottom. The model is in box 3 only.">
<rect class="part" x="2" y="2" width="170" height="48"/><text x="87" y="21" text-anchor="middle">1 Triggers</text><text x="87" y="42" text-anchor="middle">event, schedule, chat</text>
<line class="line" x1="87" y1="50" x2="87" y2="56"/><polygon points="81,54 93,54 87,62"/>
<rect class="part" x="2" y="62" width="170" height="70"/><text x="87" y="83" text-anchor="middle">2 Orchestration</text><text x="87" y="104" text-anchor="middle">durable workflow,</text><text x="87" y="125" text-anchor="middle">retries, waits</text>
<line class="line" x1="172" y1="97" x2="182" y2="97"/><polygon points="180,91 180,103 188,97"/>
<rect class="part" x="188" y="62" width="170" height="70"/><text x="273" y="83" text-anchor="middle">7 Human inbox</text><text x="273" y="104" text-anchor="middle">approve, answer,</text><text x="273" y="125" text-anchor="middle">take over</text>
<line class="line" x1="87" y1="132" x2="87" y2="138"/><polygon points="81,136 93,136 87,144"/>
<rect class="part on" x="2" y="144" width="170" height="70"/><text x="87" y="165" text-anchor="middle">3 Agent runtime</text><text x="87" y="186" text-anchor="middle">model, loop,</text><text x="87" y="207" text-anchor="middle">context, limits</text>
<line class="line" x1="87" y1="214" x2="87" y2="220"/><polygon points="81,218 93,218 87,226"/>
<rect class="part" x="2" y="226" width="170" height="70"/><text x="87" y="247" text-anchor="middle">4 Tool gateway</text><text x="87" y="268" text-anchor="middle">schemas, policy</text><text x="87" y="289" text-anchor="middle">checks, credentials</text>
<line class="line" x1="172" y1="261" x2="182" y2="261"/><polygon points="180,255 180,267 188,261"/>
<rect class="part" x="188" y="226" width="170" height="70"/><text x="273" y="247" text-anchor="middle">Systems of record</text><text x="273" y="268" text-anchor="middle">orders,</text><text x="273" y="289" text-anchor="middle">payments, CRM</text>
<line class="line" x1="87" y1="296" x2="87" y2="302"/><polygon points="81,300 93,300 87,308"/>
<rect class="part" x="2" y="308" width="170" height="48"/><text x="87" y="327" text-anchor="middle">5 Sandbox</text><text x="87" y="348" text-anchor="middle">files, network limits</text>
<rect class="part" x="2" y="368" width="356" height="48"/><text x="180" y="387" text-anchor="middle">6 Identity and policy:</text><text x="180" y="408" text-anchor="middle">who the agent is, what it may do</text>
<rect class="part" x="2" y="428" width="356" height="48"/><text x="180" y="447" text-anchor="middle">8 Observability and evals:</text><text x="180" y="468" text-anchor="middle">traces, metrics, tests</text>
</svg>`;
