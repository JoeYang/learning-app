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

// Session 10
export const DESIGNED_DECISIONS = `<svg viewBox="0 0 360 468" width="360" role="img" aria-label="The refund desk: where each decision is made. Top to bottom: tickets, a worker, the agent, a gate hook, five tools, request_refund, an approval card and pay_refund. A request can also go straight to pay_refund, with no card. A box apart holds drafts and the audit log.">
<rect class="part" x="2" y="2" width="200" height="42"/><text x="102" y="19" text-anchor="middle">tickets</text><text x="102" y="39" text-anchor="middle">table</text>
<line class="line" x1="102" y1="44" x2="102" y2="48"/><polygon points="96,48 108,48 102,56"/>
<rect class="part" x="2" y="56" width="200" height="42"/><text x="102" y="73" text-anchor="middle">Worker</text><text x="102" y="93" text-anchor="middle">one run per ticket</text>
<line class="line" x1="102" y1="98" x2="102" y2="102"/><polygon points="96,102 108,102 102,110"/>
<rect class="part on" x="2" y="110" width="200" height="42"/><text x="102" y="127" text-anchor="middle">Agent</text><text x="102" y="147" text-anchor="middle">SOP, 12 turns, $0.50</text>
<line class="line" x1="102" y1="152" x2="102" y2="156"/><polygon points="96,156 108,156 102,164"/>
<rect class="part" x="2" y="164" width="200" height="42"/><text x="102" y="181" text-anchor="middle">Gate hook</text><text x="102" y="201" text-anchor="middle">own ticket?</text>
<line class="line" x1="102" y1="206" x2="102" y2="210"/><polygon points="96,210 108,210 102,218"/>
<rect class="part" x="2" y="218" width="200" height="42"/><text x="102" y="235" text-anchor="middle">5 tools</text><text x="102" y="255" text-anchor="middle">in process</text>
<line class="line" x1="102" y1="260" x2="102" y2="264"/><polygon points="96,264 108,264 102,272"/>
<rect class="part" x="2" y="272" width="200" height="64"/><text x="102" y="290" text-anchor="middle">request_refund</text><text x="102" y="310" text-anchor="middle">amount, duplicates,</text><text x="102" y="330" text-anchor="middle">mode, limit</text>
<rect class="part" x="224" y="164" width="134" height="92"/><text x="291" y="186" text-anchor="middle">drafts,</text><text x="291" y="206" text-anchor="middle">audit_log</text><text x="291" y="226" text-anchor="middle">every call</text><text x="291" y="246" text-anchor="middle">recorded</text>
<line class="line" x1="102" y1="336" x2="102" y2="340"/><polygon points="96,340 108,340 102,348"/>
<rect class="part" x="2" y="348" width="200" height="42"/><text x="102" y="365" text-anchor="middle">Approval card</text><text x="102" y="385" text-anchor="middle">approve or reject</text>
<line class="line" x1="102" y1="390" x2="102" y2="394"/><polygon points="96,394 108,394 102,402"/>
<line class="line" x1="202" y1="304" x2="300" y2="304"/>
<line class="line" x1="300" y1="304" x2="300" y2="390"/>
<polygon points="294,390 306,390 300,402"/>
<rect class="part on" x="2" y="402" width="356" height="64"/><text x="180" y="420" text-anchor="middle">pay_refund: re-checks the order,</text><text x="180" y="440" text-anchor="middle">then pays once with</text><text x="180" y="460" text-anchor="middle">an idempotency key</text>
</svg>`;

// Session 12
export const STAIRCASE = `<svg viewBox="0 0 360 378" width="360" role="img" aria-label="Rollout as a staircase of four steps, lowest first: Shadow, Approve all, Auto small, Widen. An arrow goes from each step up to the next.">
<rect class="part on" x="2" y="293" width="200" height="83"/><text x="102" y="312" text-anchor="middle" font-weight="bold">Shadow</text><text x="102" y="332" text-anchor="middle">Drafts only</text><text x="102" y="351" text-anchor="middle">refunds recorded</text><text x="102" y="370" text-anchor="middle">nothing paid</text>
<line class="line" x1="128" y1="293" x2="128" y2="287"/><polygon points="122,288 134,288 128,279"/>
<rect class="part" x="54" y="196" width="200" height="83"/><text x="154" y="215" text-anchor="middle" font-weight="bold">Approve all</text><text x="154" y="235" text-anchor="middle">Every refund</text><text x="154" y="254" text-anchor="middle">is a card for</text><text x="154" y="273" text-anchor="middle">a person</text>
<line class="line" x1="180" y1="196" x2="180" y2="190"/><polygon points="174,191 186,191 180,182"/>
<rect class="part" x="106" y="99" width="200" height="83"/><text x="206" y="118" text-anchor="middle" font-weight="bold">Auto small</text><text x="206" y="138" text-anchor="middle">Clear, small</text><text x="206" y="157" text-anchor="middle">refunds paid</text><text x="206" y="176" text-anchor="middle">rest are cards</text>
<line class="line" x1="232" y1="99" x2="232" y2="93"/><polygon points="226,94 238,94 232,85"/>
<rect class="part" x="158" y="2" width="200" height="83"/><text x="258" y="21" text-anchor="middle" font-weight="bold">Widen</text><text x="258" y="41" text-anchor="middle">One more slice</text><text x="258" y="60" text-anchor="middle">at a time, on</text><text x="258" y="79" text-anchor="middle">evidence</text>
</svg>`;
