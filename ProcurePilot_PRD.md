**PROCUREPILOT**

**Product Requirements Document (PRD)**

*Version 1.0 \| Proposed Product Specification*

## Product Requirements Document (PRD)

**Product:** ProcurePilot

**Tagline:** Smarter Procurement. Better Negotiations. Stronger Supplier Relationships.

**Product Category:** AI-powered Procurement Intelligence and Automation

**Target Market:** Indian Micro, Small and Medium Enterprises (MSMEs)

**Document Version:** 1.0

**Status:** Proposed Product Specification

# 1. Executive Summary

ProcurePilot is an AI-powered procurement agent designed to help Indian MSMEs simplify purchasing, negotiate better deals, evaluate suppliers and maintain a continuous record of procurement activities.

Many Indian MSMEs manage procurement through fragmented communication channels such as WhatsApp, phone calls, emails, PDFs and spreadsheets. Supplier quotations, negotiated prices, delivery commitments, quality records and previous purchase information are often scattered across these channels.

This makes it difficult for businesses to determine whether a supplier is offering a competitive price, remember previous negotiation outcomes, identify reliable suppliers and make informed purchasing decisions.

ProcurePilot addresses this problem through an intelligent procurement system that manages the purchasing lifecycle:

1.  Understands purchase requirements expressed in natural language.

2.  Identifies and contacts potential suppliers.

3.  Collects and normalizes supplier quotations.

4.  Evaluates prices using historical and market information.

5.  Develops supplier-specific negotiation strategies.

6.  Negotiates prices and other commercial terms.

7.  Recommends suppliers based on overall value and reliability.

8.  Manages purchase orders and delivery tracking.

9.  Reconciles purchase orders, received goods, quality and invoices.

10\. Builds procurement memory from every completed transaction.

The central differentiator is its **Procurement Intelligence Engine**, which combines historical supplier behaviour, market-price information, negotiation outcomes and actual purchase performance to improve future procurement decisions.

ProcurePilot does not simply find the cheapest supplier. It helps businesses identify and secure the most advantageous overall purchasing agreement.

# 2. Vision and Mission

## 2.1 Vision

To become the intelligent procurement memory and decision-making platform for Indian MSMEs, enabling businesses to make smarter purchasing decisions through continuously improving supplier intelligence.

## 2.2 Mission

To eliminate inefficient, fragmented and repetitive procurement processes by introducing AI-driven sourcing, intelligent negotiation, supplier evaluation and procurement automation.

## 2.3 Product Philosophy

- \*\*Remember Every Purchase:\*\* Every quotation, negotiation, order and delivery contributes to institutional procurement memory.

- \*\*Negotiate Beyond Price:\*\* The best purchasing agreement considers price, delivery, payment terms, quality, transportation and other commercial conditions.

- \*\*Learn From Actual Outcomes:\*\* Supplier recommendations improve using verified delivery, quality and transaction data rather than quotations alone.

# 3. Problem Statement

Indian MSMEs frequently depend on informal and semi-structured procurement processes.

Their procurement activities involve:

- Communicating with suppliers through WhatsApp and phone calls.

- Collecting quotations in different formats.

- Comparing prices manually.

- Negotiating without historical pricing information.

- Tracking orders through spreadsheets and messages.

- Checking received goods against purchase orders manually.

- Reconciling invoices with agreed prices.

- Remembering supplier reliability based on individual experience.

These practices create several problems.

### 3.1 Fragmented Procurement Information

Historical quotations, purchase orders, supplier conversations and invoices are stored across different channels.

### 3.2 Inefficient Supplier Negotiations

Buyers frequently negotiate without knowing historical supplier prices, previous concessions, market benchmarks or supplier-specific negotiation behaviour.

### 3.3 Price Uncertainty

Businesses struggle to determine whether a supplier's quotation is competitive for the required quantity, specifications, location and delivery conditions.

### 3.4 Poor Supplier Evaluation

A supplier offering the lowest quotation may not necessarily provide the best quality or delivery reliability.

### 3.5 Lack of Procurement Memory

Every purchase often starts from scratch because previous procurement experiences are not systematically retained.

### 3.6 Manual Post-Purchase Reconciliation

Businesses spend time checking whether delivered quantities, product quality and invoice amounts match the agreed purchase terms.

**Core problem:** MSMEs lack an integrated intelligence system that connects historical procurement information, supplier negotiation behaviour and actual purchase outcomes to improve future purchasing decisions.

# 4. Target Users and Market

## 4.1 Primary Target Users

Procurement owners, founders, purchase managers and employees responsible for purchasing decisions in Indian MSMEs.

## 4.2 Initial Target Segments

- Small manufacturing businesses.

- Wholesale distributors.

- Food processing businesses.

- Textile and garment manufacturers.

- Construction businesses.

- Retail and hospitality businesses.

## 4.3 Initial Market Focus

The initial implementation will focus on one geographic region and one recurring product category.

The selection will depend on access to MSME participants, availability of historical procurement records and frequency of repeat purchasing.

## 4.4 User Personas

**Persona A: MSME Owner**

Needs to purchase raw materials at competitive prices but lacks dedicated procurement personnel.

Main concerns:

- Avoiding overpayment.

- Finding reliable suppliers.

- Reducing purchasing time.

- Maintaining control over spending.

**Persona B: Procurement Manager**

Regularly contacts multiple suppliers, compares quotations and negotiates commercial terms.

Main concerns:

- Historical quotation retrieval.

- Negotiation efficiency.

- Supplier performance.

- Purchase tracking.

**Persona C: Accounts / Inventory Employee**

Handles purchase orders, invoices, goods received and payment-related records.

Main concerns:

- Invoice mismatches.

- Quantity discrepancies.

- Missing purchase records.

- Supplier delivery information.

# 5. Product Goals and Objectives

## 5.1 Primary Goals

10. Automate repetitive procurement activities.

11. Improve supplier negotiation outcomes using historical procurement intelligence.

12. Provide better visibility into supplier pricing and market benchmarks.

13. Build a continuously improving supplier performance database.

14. Reduce manual effort in purchase tracking and reconciliation.

15. Help businesses make purchasing decisions based on total value rather than quoted price alone.

## 5.2 Success Criteria

ProcurePilot should demonstrate measurable improvements in:

- Time required to complete procurement activities.

- Price reduction achieved during negotiations.

- Accuracy of quotation comparisons.

- Supplier selection quality.

- Detection of purchase and invoice discrepancies.

- Retrieval of historical procurement information.

Actual targets will be established after baseline research and pilot testing.

# 6. Core Product Features and Functional Requirements

## 6.1 Natural Language Purchase Requirement

**Purpose:** Allow users to create purchase requirements without manually completing complicated forms.

The user can describe what they need using natural language or voice input.

Example:

"I need 2,000 cotton T-shirts, 180 GSM, round neck, with delivery within 15 days. My target landed price is ₹280 per piece."

The system extracts:

- Product name.

- Product specifications.

- Quantity.

- Target price.

- Delivery deadline.

- Quality requirements.

- Preferred location.

- Additional purchasing conditions.

The extracted information is presented for confirmation before sourcing begins.

**Functional requirements:**

- Accept text-based purchase requests.

- Support voice-to-text input.

- Extract structured product requirements.

- Identify missing or ambiguous specifications.

- Ask clarification questions when necessary.

- Generate a structured purchase requirement.

## 6.2 Intelligent Supplier Sourcing

**Purpose:** Identify relevant suppliers and collect competitive quotations.

ProcurePilot identifies suppliers using available supplier databases, previously used vendors, public business information and approved sourcing integrations.

The system should consider:

- Product category.

- Specifications.

- Geographic location.

- Minimum order quantity.

- Supplier availability.

- Historical performance.

- Previous buyer-supplier relationships.

**Functional requirements:**

- Search existing supplier records.

- Identify potential suppliers.

- Include previously used suppliers.

- Prepare supplier outreach messages.

- Support WhatsApp, email and other permitted communication channels.

- Track supplier responses.

- Record unanswered requests and follow-ups.

Suppliers should not be required to adopt a new portal for basic communication.

## 6.3 Intelligent Quotation Collection and Normalization

**Purpose:** Convert quotations received in different formats into comparable structured records.

Example:

- Supplier A: ₹4,900 + ₹300 transportation.

- Supplier B: ₹5,100 including transportation.

- Supplier C: ₹4,750 + GST + transportation.

ProcurePilot extracts and normalizes the information.

Information extracted:

- Unit price.

- Total price.

- GST.

- Transportation charges.

- Packaging charges.

- Minimum order quantity.

- Delivery timeline.

- Payment terms.

- Quotation validity.

- Product specifications.

The system calculates the comparable landed cost while keeping GST treatment and other applicable charges explicit.

**Functional requirements:**

- Process PDF quotations.

- Extract information from images.

- Interpret quotation messages.

- Identify missing commercial terms.

- Normalize quotations into a common format.

- Flag incompatible specifications.

- Calculate comparable effective purchasing costs.

## 6.4 Market Price Intelligence Engine

**Purpose:** Help buyers understand whether supplier quotations are competitive.

The system estimates a reasonable purchasing price range using:

16. Historical purchase prices.

17. Previous supplier quotations.

18. Final negotiated prices.

19. Product specifications.

20. Purchase quantity.

21. Location and transportation costs.

22. Seasonality, where relevant.

23. Public market-price information, where available.

Example:

A supplier quotes ₹85/kg.

ProcurePilot estimates a comparable purchasing range of ₹78–₹82/kg based on available evidence.

It informs the buyer that the quotation is above the estimated range and provides supporting historical comparisons.

**Functional requirements:**

- Maintain historical product-price records.

- Compare supplier quotations with historical prices.

- Account for quantity and product specifications.

- Display price trends.

- Estimate reasonable price ranges.

- Display data freshness and confidence.

- Distinguish observed market prices from model estimates.

The system must not present estimates as verified live market prices.

## 6.5 Supplier-Specific Negotiation Intelligence Engine

**Purpose:** Develop negotiation strategies based on individual supplier behaviour and historical transaction data.

This is one of ProcurePilot's primary differentiating capabilities.

Instead of negotiating with every supplier using the same approach, the system studies previous negotiations and identifies patterns.

For each supplier, it records:

- Initial quotation.

- Previous counteroffers.

- Final negotiated price.

- Typical price concessions.

- Negotiation rounds.

- Preferred payment terms.

- Willingness to provide discounts.

- Flexibility regarding delivery.

- MOQ flexibility.

- Previous negotiation outcomes.

Example:

**Supplier A:**

- Usually resists direct price reductions.

- Frequently offers free transportation.

- Provides better rates for bulk purchases.

- Prefers advance payment.

**Supplier B:**

- Frequently reduces prices after competing quotations.

- Offers longer credit periods.

- Has limited delivery flexibility.

ProcurePilot uses this information to develop different negotiation strategies for each supplier.

**Functional requirements:**

- Retrieve historical supplier negotiations.

- Identify supplier-specific negotiation patterns.

- Generate target prices.

- Establish maximum acceptable prices based on buyer policies.

- Generate opening offers and counteroffers.

- Recommend alternative commercial concessions.

- Track negotiation progress.

- Record final negotiated terms.

## 6.6 Multi-Variable Negotiation Agent

**Purpose:** Optimize the entire commercial agreement instead of negotiating only the product price.

The system can negotiate:

- Unit price.

- Minimum order quantity.

- Payment terms.

- Credit period.

- Delivery schedules.

- Transportation charges.

- Packaging.

- Partial deliveries.

- Quality guarantees.

- Replacement conditions.

Example:

The supplier refuses to reduce the price below ₹270.

ProcurePilot evaluates whether the buyer could obtain a better overall agreement through:

- Free transportation.

- Longer payment periods.

- Reduced advance payment.

- Improved delivery commitments.

The system compares the financial and operational impact of different combinations.

**Functional requirements:**

- Support multi-variable negotiation.

- Generate counteroffers.

- Evaluate commercial trade-offs.

- Calculate total effective cost.

- Respect buyer-defined constraints.

- Record every offer and counteroffer.

- Escalate negotiations requiring human intervention.

All final purchasing agreements require buyer approval.

## 6.7 Negotiation Simulator

**Purpose:** Allow buyers to evaluate potential negotiation strategies before engaging suppliers.

The simulator uses historical supplier responses and available transaction information to generate possible negotiation scenarios.

Example:

Initial supplier quotation: ₹280/unit.

Buyer target: ₹250/unit.

Possible scenarios:

- Supplier accepts a lower price in exchange for bulk commitment.

- Supplier offers a smaller discount with free transportation.

- Supplier refuses a price reduction but offers longer payment terms.

The simulator displays:

- Proposed opening offer.

- Possible counteroffers.

- Alternative commercial terms.

- Estimated negotiation outcomes.

- Supporting historical evidence.

Scenario probabilities must only be displayed when supported by sufficient historical data and a validated prediction model.

## 6.8 Intelligent Supplier Evaluation and Recommendation

**Purpose:** Recommend the most suitable supplier using multiple procurement factors.

Supplier evaluation considers:

- Final landed cost.

- Historical price competitiveness.

- Quality performance.

- On-time delivery.

- Defect rate.

- Negotiation flexibility.

- Payment terms.

- Previous order fulfilment.

Example:

**Supplier A:** Lower price, moderate delivery reliability, higher defect rate.

**Supplier B:** Slightly higher price, strong delivery reliability, consistent product quality.

ProcurePilot presents the trade-offs and recommends the most suitable option based on the buyer's priorities.

**Functional requirements:**

- Maintain supplier performance profiles.

- Calculate evidence-backed performance metrics.

- Compare suppliers.

- Explain recommendations.

- Allow buyers to customize evaluation priorities.

- Distinguish verified transaction data from missing information.

- Avoid treating insufficient history as poor performance.

## 6.9 Purchase Order Generation and Management

**Purpose:** Convert approved negotiations into structured purchase orders.

After the buyer selects a supplier and approves the negotiated terms, ProcurePilot generates a purchase order.

The PO contains:

- Buyer details.

- Supplier details.

- Product specifications.

- Quantity.

- Agreed price.

- Taxes and additional charges.

- Payment terms.

- Delivery schedule.

- Quality requirements.

- Other agreed conditions.

The system tracks the PO status:

- Draft.

- Awaiting approval.

- Sent.

- Acknowledged.

- Partially delivered.

- Completed.

- Cancelled.

## 6.10 Delivery Tracking and Follow-ups

**Purpose:** Track whether suppliers fulfil delivery commitments.

ProcurePilot records:

- Promised delivery date.

- Actual delivery date.

- Quantity expected.

- Quantity received.

- Partial deliveries.

- Reported delays.

- Outstanding quantities.

When a supplier reports a delay, the system identifies the affected purchase order and informs the buyer.

It can suggest:

- Partial shipment.

- Revised delivery commitment.

- Alternative suppliers.

- Escalation to the buyer.

## 6.11 Purchase Reconciliation

**Purpose:** Identify discrepancies between the original agreement and actual purchase outcomes.

The system compares four important records:

24. Purchase Order.

25. Goods Received.

26. Quality Inspection.

27. Supplier Invoice.

Example:

- Ordered: 2,000 units.

- Received: 1,950 units.

- Defective: 37 units.

- Invoiced: 2,000 units.

ProcurePilot flags:

- 50 missing units.

- 37 defective units.

- Potential invoice overbilling.

- Quantity discrepancy requiring resolution.

**Functional requirements:**

- Compare PO and goods-received quantities.

- Compare agreed and invoiced prices.

- Identify missing quantities.

- Record defective products.

- Detect duplicate or inconsistent invoices.

- Generate discrepancy reports.

- Maintain evidence for each discrepancy.

## 6.12 Procurement Memory Engine

**Purpose:** Build a persistent, continuously updated record of procurement transactions and supplier behaviour.

This is the foundation of ProcurePilot's long-term value.

The system stores:

- Previous quotations.

- Negotiation transcripts.

- Final commercial agreements.

- Purchase orders.

- Delivery performance.

- Quality outcomes.

- Invoice discrepancies.

- Supplier responses.

- Historical purchase prices.

Every completed transaction updates the supplier's profile.

For future purchases, the system uses this information to improve:

- Supplier selection.

- Price estimation.

- Negotiation strategy.

- Delivery risk assessment.

- Quality evaluation.

The memory system should retain transaction-level evidence rather than relying only on aggregated supplier scores.

# 7. Core User Journey

28. \*\*Requirement:\*\* The buyer enters a requirement using text or voice.

29. \*\*Requirement Processing:\*\* AI extracts specifications, quantities, target prices and delivery requirements.

30. \*\*Supplier Sourcing:\*\* The system identifies relevant suppliers and prepares outreach.

31. \*\*Quotation Collection:\*\* Supplier responses are collected and normalized.

32. \*\*Price Intelligence:\*\* The system compares quotations with historical and available market-price information.

33. \*\*Negotiation Strategy:\*\* The Negotiation Intelligence Engine develops supplier-specific strategies.

34. \*\*Negotiation:\*\* The AI negotiates price and other commercial terms within buyer-defined limits.

35. \*\*Supplier Recommendation:\*\* The system compares final offers and recommends suitable suppliers.

36. \*\*Purchase Approval:\*\* The buyer reviews and approves the final agreement.

10\. **Purchase Order:** The system generates and sends the approved PO.

11\. **Delivery and Reconciliation:** The system tracks delivery and checks received goods, quality and invoices.

12\. **Procurement Memory:** Verified transaction outcomes update supplier profiles and improve future purchasing decisions.

# 8. AI/ML and Technical Architecture

ProcurePilot uses a hybrid architecture combining LLMs, machine learning, deterministic processing and agentic orchestration.

## 8.1 Agentic Orchestration Layer

A LangGraph-based workflow coordinates specialized agents:

- Requirement Understanding Agent.

- Supplier Sourcing Agent.

- Quotation Analysis Agent.

- Price Intelligence Agent.

- Negotiation Strategy Agent.

- Negotiation Execution Agent.

- Supplier Evaluation Agent.

- Purchase Management Agent.

- Delivery Monitoring Agent.

- Reconciliation Agent.

Agents exchange structured information through controlled workflow states.

## 8.2 LLM Layer

Responsibilities:

- Understand natural-language requirements.

- Extract information from supplier messages.

- Interpret quotations and invoices.

- Understand supplier responses.

- Generate negotiation messages.

- Explain supplier recommendations.

- Prepare discrepancy reports.

The LLM does not independently determine financial calculations or override purchasing restrictions.

## 8.3 Machine Learning Layer

**Price Prediction Model**

Estimates expected purchasing price using product specifications, quantity, historical prices, location and time-related factors.

Potential algorithms:

- XGBoost.

- Random Forest.

- Gradient Boosting Regression.

**Supplier Reliability Model**

Estimates supplier reliability using historical delivery and quality outcomes.

**Delivery Prediction Model**

Estimates likely delivery delays based on historical supplier performance and order characteristics.

**Negotiation Outcome Model**

Studies historical negotiations to estimate supplier response patterns and likely concessions.

**Anomaly Detection Model**

Identifies unusual price movements, invoice mismatches and inconsistent supplier behaviour.

Potential algorithms:

- Isolation Forest.

- Statistical anomaly detection.

- Classification models where labelled data is available.

These models should only be introduced when sufficient representative data is available. Early versions can use transparent rules and statistical baselines.

## 8.4 Deterministic Processing and Guardrails

Critical business decisions must be controlled by deterministic logic.

Examples:

- Maximum purchasing budget.

- Maximum acceptable unit price.

- Authorized suppliers.

- Maximum quantity.

- Approval thresholds.

- Payment restrictions.

- Required specifications.

- Contractual conditions.

The LLM cannot override these rules.

Every final offer and purchase order must pass the relevant policy checks.

# 9. High-Level System Architecture

The proposed system consists of:

37. User Interface.

38. Communication Integration Layer.

39. AI Orchestration Engine.

40. Supplier Database.

41. Quotation Processing Engine.

42. Price Intelligence Engine.

43. Negotiation Intelligence Engine.

44. Supplier Evaluation Engine.

45. Purchase Management Module.

10\. Reconciliation Engine.

11\. Procurement Memory Database.

12\. Policy and Approval Engine.

### Suggested Technology Stack

| Layer               | Proposed Technology                             |
|---------------------|-------------------------------------------------|
| Frontend            | Next.js, React, Tailwind CSS                    |
| Backend             | Python, FastAPI                                 |
| Database            | PostgreSQL                                      |
| Vector Search       | pgvector                                        |
| AI Orchestration    | LangGraph                                       |
| LLM                 | Gemini / OpenAI API                             |
| Document Processing | OCR, document extraction and vision models      |
| ML                  | Scikit-learn, XGBoost                           |
| Communication       | WhatsApp Business Cloud API, email integrations |
| Storage             | Supabase Storage                                |
| Authentication      | Supabase Auth                                   |
| Deployment          | Cloud hosting                                   |

Technology choices may change during implementation.

# 10. Data Model

The proposed database contains the following core entities.

### Buyer

- buyer_id

- business_name

- industry

- location

- purchasing_preferences

- approval_policies

### Supplier

- supplier_id

- supplier_name

- contact_details

- product_categories

- location

- verification_status

### SupplierMemory

- supplier_id

- historical_price_data

- price_competitiveness

- on_time_delivery_rate

- quality_score

- defect_rate

- negotiation_flexibility

- average_lead_time

### Requirement

- requirement_id

- buyer_id

- product_specification

- quantity

- target_price

- delivery_window

### Quote

- quote_id

- requirement_id

- supplier_id

- raw_quote

- normalized_price

- taxes

- transportation_cost

- payment_terms

- delivery_terms

### Negotiation

- negotiation_id

- quote_id

- initial_offer

- counteroffers

- final_price

- final_terms

- negotiation_history

- negotiation_outcome

### PurchaseOrder

- po_id

- negotiation_id

- supplier_id

- quantity

- agreed_price

- payment_terms

- delivery_schedule

- status

### Delivery

- delivery_id

- po_id

- expected_quantity

- received_quantity

- actual_delivery_date

- inspection_status

### Reconciliation

- reconciliation_id

- po_id

- invoice_amount

- received_quantity

- defective_quantity

- discrepancy_flags

- resolution_status

All major records should be linked so the complete history of a purchase can be retrieved.

# 11. User Interface Requirements

## 11.1 Dashboard

The dashboard should display:

- Active procurement requests.

- Ongoing negotiations.

- Pending supplier quotations.

- Approved purchase orders.

- Expected deliveries.

- Delayed deliveries.

- Reconciliation alerts.

- Supplier performance summaries.

## 11.2 Procurement Workspace

A centralized workspace where users can:

- Create requirements.

- Review supplier quotations.

- Compare suppliers.

- View historical prices.

- Review negotiation strategies.

- Approve or reject counteroffers.

## 11.3 Supplier Intelligence Dashboard

Displays:

- Supplier transaction history.

- Historical prices.

- Negotiation outcomes.

- Delivery performance.

- Quality performance.

- Payment terms.

- Supplier-specific negotiation patterns.

## 11.4 Negotiation Interface

A conversation-based interface showing:

- Supplier messages.

- AI-generated counteroffers.

- Negotiation history.

- Target price.

- Maximum authorized price.

- Alternative commercial terms.

- Buyer approval controls.

## 11.5 Purchase and Reconciliation Dashboard

Displays:

- Purchase orders.

- Delivery progress.

- Goods received.

- Inspection records.

- Invoice comparisons.

- Discrepancy reports.

# 12. Non-Functional Requirements

## Performance

- Common dashboard operations should be responsive.

- Document extraction should provide progress and processing status.

- Financial calculations should be deterministic and auditable.

## Reliability

- Procurement records must be persisted.

- Failed communication attempts must be recoverable.

- Duplicate supplier responses should be handled safely.

## Security

- Encrypt sensitive business information in transit and at rest.

- Implement role-based access control.

- Protect supplier and buyer contact information.

- Maintain audit logs.

- Restrict access to financial and commercial records.

## Explainability

- Supplier recommendations must show supporting factors.

- Price estimates must include their data basis.

- Negotiation recommendations must explain their reasoning.

- Risk scores must distinguish verified evidence from predictions.

## Scalability

The architecture should support increasing numbers of businesses, suppliers, quotations and procurement transactions without requiring a complete redesign.

# 13. Human-in-the-Loop and Approval Policies

ProcurePilot is designed as an AI assistant with controlled purchasing authority.

The following actions require buyer approval:

- Final supplier selection.

- Final negotiated commercial agreement.

- Purchase order issuance.

- Changes to approved purchasing terms.

- High-value purchases.

- Exceptional payment arrangements.

The AI may independently:

- Extract quotation information.

- Compare prices.

- Generate negotiation strategies.

- Prepare counteroffers.

- Monitor delivery updates.

- Identify discrepancies.

- Prepare reports.

No payment should be made automatically as part of the initial product scope.

# 14. MVP Scope

The first version should demonstrate the central procurement intelligence loop without attempting to become a complete ERP replacement.

## MVP Features

46. Natural-language purchase requirement creation.

47. Supplier database and basic supplier sourcing.

48. PDF, image and message-based quotation extraction.

49. Quotation normalization and comparison.

50. Historical price tracking.

51. Supplier-specific negotiation strategy generation.

52. AI-assisted multi-variable negotiation with buyer approval.

53. Supplier comparison and recommendations.

54. Purchase order generation.

10\. Basic delivery and invoice reconciliation.

11\. Supplier performance memory.

## Out of Scope for MVP

- Full ERP replacement.

- SAP Ariba and Coupa integrations.

- Fully autonomous purchasing and payments.

- Advanced multi-country supplier sourcing.

- Large-scale supplier marketplace.

- Fully autonomous voice calling.

- Complex predictive models requiring unavailable historical datasets.

WhatsApp integration can initially support controlled message forwarding and supplier communication, with deeper automation added after the workflow is validated.

# 15. Research and Validation Plan

## 15.1 Research Objective

To determine whether historical procurement data, supplier behaviour and market-price information can improve AI-assisted negotiation and supplier-selection decisions.

## 15.2 Primary Research

Proposed participants:

- 20–30 MSMEs for surveys.

- 5–10 procurement decision-makers for interviews.

- A smaller group willing to provide anonymized procurement records.

## 15.3 Data Collection

The study will collect:

- Supplier quotations.

- Final negotiated prices.

- Previous purchase prices.

- Negotiation rounds.

- Payment terms.

- Delivery commitments.

- Actual delivery outcomes.

- Product quality information.

- Invoice discrepancies.

- Current procurement practices.

- Time spent on procurement activities.

## 15.4 Experimental Evaluation

The negotiation intelligence system can be tested against two approaches:

**Baseline A: Conventional Negotiation**

Negotiation using the current quotation and basic buyer requirements, without historical supplier-specific intelligence.

**Approach B: ProcurePilot-Assisted Negotiation**

Negotiation using historical supplier prices, previous concessions, market benchmarks and supplier-specific negotiation behaviour.

Both approaches should use comparable scenarios and constraints.

## 15.5 Evaluation Metrics

| Metric                     | Purpose                                       |
|----------------------------|-----------------------------------------------|
| Price reduction percentage | Measures reduction from initial quotation     |
| Landed cost improvement    | Evaluates total purchase cost                 |
| Negotiation success rate   | Measures successful commercial agreements     |
| Negotiation rounds         | Measures negotiation efficiency               |
| Term improvement           | Evaluates payment and delivery concessions    |
| Supplier selection quality | Compares recommendations with actual outcomes |
| Reconciliation accuracy    | Measures mismatch detection performance       |
| Time saved                 | Measures operational efficiency               |

The research must distinguish simulated negotiation performance from real-world supplier negotiation results.

# 16. Monetization Strategy

ProcurePilot will follow a subscription-based SaaS model.

Potential pricing structure:

**Starter**

- Basic procurement records.

- Supplier database.

- Quotation extraction.

- Manual comparison.

**Professional**

- AI negotiation intelligence.

- Historical price analysis.

- Supplier performance tracking.

- Purchase order management.

- Reconciliation.

**Business**

- Advanced procurement analytics.

- Multiple users.

- Larger transaction volumes.

- Advanced integrations.

- Customized approval policies.

Pricing will be determined through pilot feedback and willingness-to-pay research.

The primary monetization model will be recurring subscriptions rather than commissions on completed supplier transactions.

# 17. Go-to-Market Strategy

### Phase 1: Focused Pilot

Select one product category and one geographic region.

Work with a small group of MSMEs to understand actual purchasing workflows and validate quotation extraction, supplier memory and negotiation recommendations.

### Phase 2: Negotiation Intelligence

Introduce historical supplier analysis, price benchmarking and multi-variable negotiation.

Measure whether these capabilities improve commercial outcomes.

### Phase 3: Procurement Lifecycle Expansion

Introduce more advanced PO management, delivery tracking and reconciliation.

### Phase 4: Market Expansion

Expand into additional product categories, regions and MSME segments based on demonstrated retention and product value.

# 18. Risks and Mitigation

| Risk                                     | Mitigation                                                                                 |
|------------------------------------------|--------------------------------------------------------------------------------------------|
| Insufficient historical procurement data | Begin with transparent rules and gradually introduce trained models                        |
| Inaccurate quotation extraction          | Require user confirmation for important fields                                             |
| Incorrect market-price estimates         | Show data sources, confidence and freshness                                                |
| Suppliers refusing AI negotiation        | Keep communication human-friendly and channel-native                                       |
| LLM generating unrealistic offers        | Use deterministic commercial limits                                                        |
| Incorrect supplier scoring               | Use verified transaction outcomes and explainable metrics                                  |
| Poor supplier response rates             | Support follow-ups and multiple communication channels                                     |
| Unauthorized purchasing                  | Require buyer approval for final commitments                                               |
| Data confidentiality concerns            | Anonymization, encryption and access control                                               |
| Strong competition                       | Focus on supplier-specific negotiation intelligence and evidence-backed procurement memory |

# 19. Future Enhancements

Potential future capabilities include:

- Advanced supplier demand forecasting.

- Automated purchase planning.

- Inventory-aware procurement recommendations.

- Multi-agent supplier negotiation.

- Predictive supplier risk monitoring.

- Automated contract and agreement analysis.

- Integration with accounting and inventory systems.

- Multilingual voice-based procurement.

- Advanced market-price intelligence.

- Negotiation strategy optimization using reinforcement learning, subject to sufficient data and safe evaluation.

These features are not required for the initial implementation.

# 20. Product Differentiation and Competitive Positioning

ProcurePilot operates in an existing procurement software market.

Its positioning should not rely on claiming that AI sourcing, supplier negotiation or reconciliation are entirely new.

Instead, its proposed differentiation is the combination of:

55. Supplier-specific negotiation intelligence derived from historical transactions.

56. Market-aware price benchmarking.

57. Multi-variable commercial negotiation.

58. Procurement memory that retains complete transaction-level outcomes.

59. Supplier recommendations based on actual performance rather than quotation price alone.

The central product principle is:

**ProcurePilot should become better at purchasing for a business every time that business completes another transaction.**

# 21. Final Product Definition

ProcurePilot is an AI-powered procurement intelligence and automation platform built for Indian MSMEs.

It transforms fragmented purchasing activities into a structured and continuously improving procurement workflow.

By combining supplier sourcing, quotation analysis, market-price intelligence, supplier-specific negotiation, multi-variable commercial optimization, purchase management and procurement memory, ProcurePilot helps businesses make more informed purchasing decisions and secure better overall commercial agreements.

### The Core Promise

**Find the right supplier. Negotiate the right deal. Remember every outcome. Make the next purchase smarter.**

**End of Product Requirements Document**
