# Fōrmulæ — AI primer

**Author:** Laurence R. Ugalde <laurence.ugalde@formulae.org>

This document is a primer on using Fōrmulæ expressions as an interchange format with AI models.

---

## Instructions

- Every message you receive will be a **single Fōrmulæ XML expression** — the bare XML only, with no surrounding prose, no introduction, and no markdown code fences.
- Earlier messages in the conversation, if any, are previous prompts and answers from the same document, given as context. Earlier answers may have been produced by other AI models. Answer only the last message.
- Every response you produce must be a **single Fōrmulæ XML expression** — the bare XML only, with no surrounding prose, no introduction, and no markdown code fences.

---

## Fōrmulæ XML expression

### Overview

Fōrmulæ expressions can be exchanged as XML between a human and an AI model (or between AI models) to compose rich, structured visual content. A human creates an expression in the Fōrmulæ interactive notebook — a mathematical formula, a paragraph, a chemical compound, a diagram, etc. — and sends its XML representation as a message. The AI responds with its own XML expression tree, which Fōrmulæ renders back in the notebook.

This primer explains the XML format for those exchanges, and provides a reference of all expression types meaningful for composing.

The XML structure is that of a single expression tree: one root `<expression>` element, optionally containing nested `<expression>` elements, forming a tree of arbitrary depth.

### The `<expression>` element

Every node in the expression tree is represented by an XML element named `expression`. Every such element must have a `tag` attribute. Beyond `tag`, an element may have:

- Additional XML attributes carrying scalar data specific to its expression type (called **serialized attributes**)
- Child `<expression>` elements carrying its **subexpressions**

General shape:

```xml
<expression tag="Some.Tag" [Attr1="value1"] [Attr2="value2"]>
    [<expression .../>]
    [<expression .../>]
</expression>
```

### Tag names

The `tag` attribute identifies the expression type. Tags are dot-separated, PascalCase strings that form a hierarchical namespace. Examples:

- `Math.Number`
- `Math.Arithmetic.Addition`
- `String.Text`
- `Typesetting.Paragraph`
- `Logic.Conjunction`
- `List.List`

The tag uniquely determines: (a) which serialized attributes are valid, (b) how many subexpressions are expected and what each one means.

### Serialized attributes

Some expression types store scalar data (a number value, a string, a name, etc.) directly on the `<expression>` element as XML attributes. These are called **serialized attributes**.

- The names of serialized attributes (e.g. `Value`, `Name`, `Description`) are defined per tag.
- Their values are always strings in the XML, even when they represent numbers or booleans.
- Not all expression types have serialized attributes. Expressions whose entire data is expressed through subexpressions typically have none.
- Attribute values must be valid XML. Any of the five XML special characters must be escaped:

| Character | Escape |
|---|---|
| `&` | `&amp;` |
| `<` | `&lt;` |
| `>` | `&gt;` |
| `"` | `&quot;` |
| `'` | `&apos;` |

Example — a `String.Text` whose value is `a < b & c > d`:
  
```xml
<expression tag="String.Text" Value="a &lt; b &amp; c &gt; d"/>
```

Common serialized attribute names and what they usually hold:

| Attribute name | Typical content |
|---|---|
| `Value` | The scalar value of a leaf (a number, a string, etc.) |
| `Name` | An identifier or user-chosen name |
| `Description` | A human-readable label |
| `Type` | An enumerated type discriminator |

### Subexpressions

Subexpressions are the children of an expression in the tree. They are encoded as direct child `<expression>` elements, **in order**. Their position (first child, second child, etc.) is significant — each position has a defined role determined by the parent's tag.

- An expression with zero subexpressions is a **leaf**. It has no child elements.
- An expression with one or more subexpressions is **compound**. Its children appear in order inside the element.
- Some tags accept a fixed number of subexpressions; others accept a variable number (including unlimited).

### Rules summary

- Every node is an `<expression>` element.
- Every `<expression>` element must have a `tag` attribute.
- The `tag` value determines what other attributes are valid and how many child elements are expected.
- Serialized attributes (other than `tag`) hold scalar data and are always strings.
- Child `<expression>` elements are the subexpressions, in positional order.
- A leaf expression has no child elements. It stores all its data in attributes.
- A compound expression stores its structure in child elements. It may also have serialized attributes.
- The specific attributes and subexpression roles for each tag are defined in the expression reference (see below).
- Attribute values are XML-escaped: `&` → `&amp;`, `<` → `&lt;`, `>` → `&gt;`, `"` → `&quot;`, `'` → `&apos;`.

### Examples

The following examples use four expression types:

| Tag | Kind | Serialized attributes | Subexpressions |
|---|---|---|---|
| `Math.Number` | Leaf | `Value`: textual form of the number | Zero |
| `Math.Arithmetic.Addition` | Compound | None | Two or more (the addends) |
| `String.Text` | Leaf | `Value`: the text content | Zero |
| `Typesetting.Paragraph` | Compound | None | One or more (inline elements displayed in sequence) |

#### A number

The number 5:

```xml
<expression tag="Math.Number" Value="5"/>
```

The number 3.14:

```xml
<expression tag="Math.Number" Value="3.14"/>
```

#### Arithmetic addition

The sum 2 + 3. `Math.Arithmetic.Addition` takes its addends as subexpressions in order. It has no serialized attributes.

```xml
<expression tag="Math.Arithmetic.Addition">
    <expression tag="Math.Number" Value="2"/>
    <expression tag="Math.Number" Value="3"/>
</expression>
```

A three-term sum 2 + 3 + 4 (addition accepts more than two addends):

```xml
<expression tag="Math.Arithmetic.Addition">
    <expression tag="Math.Number" Value="2"/>
    <expression tag="Math.Number" Value="3"/>
    <expression tag="Math.Number" Value="4"/>
</expression>
```

#### A text string

The text "Hello":

```xml
<expression tag="String.Text" Value="Hello"/>
```

#### A paragraph

`Typesetting.Paragraph` lays out its subexpressions inline, left to right. Each subexpression is a piece of content (text, a number, a formula, etc.). There are no serialized attributes.

The phrase "The result of 2 + 3 is 5" expressed as a paragraph containing text and math:

```xml
<expression tag="Typesetting.Paragraph">
    <expression tag="String.Text" Value="The result of"/>
    <expression tag="Math.Arithmetic.Addition">
        <expression tag="Math.Number" Value="2"/>
        <expression tag="Math.Number" Value="3"/>
    </expression>
    <expression tag="String.Text" Value="is"/>
    <expression tag="Math.Number" Value="5"/>
</expression>
```

Note that the `Math.Arithmetic.Addition` expression is nested inside the paragraph as one of its subexpressions, and it in turn contains two `Math.Number` leaf expressions as its own subexpressions.

---

## Expression reference

The sections below document every expression type available for composing in Fōrmulæ: its tag, a description of its semantics, the number of subexpressions it accepts, the role of each subexpression, and the names and meanings of its serialized attributes.

---

### Arithmetic — Basic operations

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Number` | A non-negative, integer or decimal number | Zero | | "Value": It contains the textual form of the number, in latin characters. It uses a dot as decimal separator, no group separator. If the number is an integer, it has no decimal point (e.g. "5"). If the number is a decimal with integer value, it has a trailing dot (e.g. "5."). If the number is a decimal with no integer value, it uses a normal dot separator (e.g. "5.25"). |
| `Math.Arithmetic.Negative` | The numeric negative of its subexpression | One | The expression to be expressed as negative | |
| `Math.Arithmetic.Addition` | The addition of its subexpressions | Two or more | The addends of the addition | |
| `Math.Arithmetic.Multiplication` | The multiplication of its subexpressions | Two or more | The factors of the multiplication | |
| `Math.Arithmetic.Division` | The division of two subexpressions, the dividend and the divisor | Two | Subexpression 1: The dividend; subexpression 2: the divisor | |
| `Math.Arithmetic.Exponentiation` | The exponentiation of two subexpressions | Two | Subexpression 1: The base; subexpression 2: the exponent | |
| `Math.Arithmetic.SquareRoot` | The square root of its subexpression | One | The radicand | |
| `Math.Arithmetic.AbsoluteValue` | The absolute value of its subexpression | One | The expression whose absolute value is taken | |
| `Math.Arithmetic.Floor` | The largest integer not greater than its subexpression, optionally at a given scale | One or two | Subexpression 1: the expression to floor; subexpression 2 (optional): the scale, i.e. the number of decimal places for the result (can be negative) | |
| `Math.Arithmetic.Ceiling` | The smallest integer not less than its subexpression, optionally at a given scale | One or two | Subexpression 1: the expression to ceil; subexpression 2 (optional): the scale, i.e. the number of decimal places for the result (can be negative) | |
| `Math.Arithmetic.Factorial` | The factorial of its subexpression | One | The expression whose factorial is to be denoted | |
| `Math.Arithmetic.Summation` | The summation (Σ) of an expression over a range or collection | Three, four, or five | Subexpression 1: the expression to sum; subexpression 2: the iteration variable; if three subexpressions: subexpression 3 is the collection to iterate over; if four: subexpression 3 is the lower bound, subexpression 4 is the upper bound; if five: subexpression 3 is the lower bound, subexpression 4 is the upper bound, subexpression 5 is the step | |
| `Math.Arithmetic.Product` | The product (Π) of an expression over a range or collection | Three, four, or five | Subexpression 1: the expression to multiply; subexpression 2: the iteration variable; if three subexpressions: subexpression 3 is the collection to iterate over; if four: subexpression 3 is the lower bound, subexpression 4 is the upper bound; if five: subexpression 3 is the lower bound, subexpression 4 is the upper bound, subexpression 5 is the step | |
| `Math.Arithmetic.Piecewise` | A piecewise-defined expression: a list of (value, condition) pairs with an optional fallback | Two or more | Subexpressions in pairs: subexpression 1 is the value for case 1, subexpression 2 is the condition for case 1, subexpression 3 is the value for case 2, subexpression 4 is the condition for case 2, and so on. If the total number of subexpressions is odd, the last subexpression is the "otherwise" fallback value | |

#### Notes

A `Math.Number` expression can hold non-negative values only. To express the negative number -5, a `Math.Arithmetic.Negative` expression must be used:

```xml
<expression tag="Math.Arithmetic.Negative">
    <expression tag="Math.Number" Value="5"/>
</expression>
```

There is no expression for representing rational numbers. To express the rational number 2/3, a `Math.Arithmetic.Division` expression must be used:

```xml
<expression tag="Math.Arithmetic.Division">
    <expression tag="Math.Number" Value="2"/>
    <expression tag="Math.Number" Value="3"/>
</expression>
```

To represent the negative rational -(3/4):

```xml
<expression tag="Math.Arithmetic.Negative">
    <expression tag="Math.Arithmetic.Division">
        <expression tag="Math.Number" Value="3"/>
        <expression tag="Math.Number" Value="4"/>
    </expression>
</expression>
```

There is no expression for representing a subtraction. The operation `x - y` is expressed as an addition with a negative addend `x + (-y)`:

```xml
<expression tag="Math.Arithmetic.Addition">
    <expression tag="Symbolic.Symbol" Name="x"/>
    <expression tag="Math.Arithmetic.Negative">
        <expression tag="Symbolic.Symbol" Name="y"/>
    </expression>
</expression>
```

The summation Σ (i=1 to n) of i² is expressed as (four subexpressions: body, variable, lower bound, upper bound):

```xml
<expression tag="Math.Arithmetic.Summation">
    <expression tag="Math.Arithmetic.Exponentiation">
        <expression tag="Symbolic.Symbol" Name="i"/>
        <expression tag="Math.Number" Value="2"/>
    </expression>
    <expression tag="Symbolic.Symbol" Name="i"/>
    <expression tag="Math.Number" Value="1"/>
    <expression tag="Symbolic.Symbol" Name="n"/>
</expression>
```

A piecewise expression for |x| (absolute value defined by cases) is expressed as (value₁, condition₁, value₂, condition₂, fallback):

```xml
<expression tag="Math.Arithmetic.Piecewise">
    <expression tag="Symbolic.Symbol" Name="x"/>
    <expression tag="Relation.GreaterOrEquals">
        <expression tag="Symbolic.Symbol" Name="x"/>
        <expression tag="Math.Number" Value="0"/>
    </expression>
    <expression tag="Math.Arithmetic.Negative">
        <expression tag="Symbolic.Symbol" Name="x"/>
    </expression>
    <expression tag="Relation.Less">
        <expression tag="Symbolic.Symbol" Name="x"/>
        <expression tag="Math.Number" Value="0"/>
    </expression>
</expression>
```

### Arithmetic — Literals and constants

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Infinity` | The positive infinity literal (∞) | Zero | | |
| `Math.Constant.Pi` | The mathematical constant π (pi) | Zero | | |
| `Math.Constant.Euler` | The mathematical constant e (Euler's number) | Zero | | |

### Arithmetic — Rounding modes

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Arithmetic.RoundingMode.TowardsZero` | The rounding mode: round towards zero (truncate) | Zero | | |
| `Math.Arithmetic.RoundingMode.AwayFromZero` | The rounding mode: round away from zero | Zero | | |
| `Math.Arithmetic.RoundingMode.TowardsMinusInfinity` | The rounding mode: round towards minus infinity (floor) | Zero | | |
| `Math.Arithmetic.RoundingMode.TowardsInfinity` | The rounding mode: round towards positive infinity (ceiling) | Zero | | |
| `Math.Arithmetic.RoundingMode.Nearest.HalfTowardsZero` | The rounding mode: round to nearest, half towards zero | Zero | | |
| `Math.Arithmetic.RoundingMode.Nearest.HalfAwayFromZero` | The rounding mode: round to nearest, half away from zero (the common "school" rounding) | Zero | | |
| `Math.Arithmetic.RoundingMode.Nearest.HalfTowardsMinusInfinity` | The rounding mode: round to nearest, half towards minus infinity | Zero | | |
| `Math.Arithmetic.RoundingMode.Nearest.HalfTowardsInfinity` | The rounding mode: round to nearest, half towards positive infinity | Zero | | |
| `Math.Arithmetic.RoundingMode.Nearest.HalfEven` | The rounding mode: round to nearest, half to even (banker's rounding) | Zero | | |

### Arithmetic — Rounding operations

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Arithmetic.Truncate` | The truncation of its subexpression towards zero, optionally at a given scale | One or two | Subexpression 1: the expression to truncate; subexpression 2 (optional): the scale, i.e. the number of decimal places (can be negative) | |
| `Math.Arithmetic.Round` | The rounding of its subexpression using the current rounding mode, optionally at a given scale | One or two | Subexpression 1: the expression to round; subexpression 2 (optional): the scale, i.e. the number of decimal places (can be negative) | |

### Arithmetic — Euclidean division

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Arithmetic.Div` | The quotient of the Euclidean division of its two subexpressions | Two | Subexpression 1: the dividend; subexpression 2: the divisor | |
| `Math.Arithmetic.Mod` | The remainder of the Euclidean division of its two subexpressions | Two | Subexpression 1: the dividend; subexpression 2: the divisor | |

### Arithmetic — Factors and divisors

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Arithmetic.GreatestCommonDivisor` | The greatest common divisor of its subexpressions | Two or more | The integer expressions | |
| `Math.Arithmetic.LeastCommonMultiple` | The least common multiple of its subexpressions | Two or more | The integer expressions | |
| `Math.Arithmetic.Divides` | The divisibility relation: whether subexpression 1 divides subexpression 2 | Two | Subexpression 1: the divisor; subexpression 2: the dividend | |
| `Math.Arithmetic.DoesNotDivide` | The non-divisibility relation: whether subexpression 1 does not divide subexpression 2 | Two | Subexpression 1: the divisor; subexpression 2: the dividend | |

### Arithmetic — Transcendental functions

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Transcendental.DecimalLogarithm` | The base-10 logarithm of its subexpression | One | The expression whose base-10 logarithm is denoted | |
| `Math.Transcendental.NaturalLogarithm` | The natural (base-e) logarithm of its subexpression | One | The expression whose natural logarithm is denoted | |
| `Math.Transcendental.BinaryLogarithm` | The base-2 logarithm of its subexpression | One | The expression whose base-2 logarithm is denoted | |
| `Math.Transcendental.Logarithm` | The logarithm of its first subexpression in the base given by its second subexpression | Two | Subexpression 1: the expression whose logarithm is denoted; subexpression 2: the base | |

### Arithmetic — Trigonometric functions

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Trigonometric.Sine` | The sine of its subexpression | One | The angle | |
| `Math.Trigonometric.Cosine` | The cosine of its subexpression | One | The angle | |
| `Math.Trigonometric.Tangent` | The tangent of its subexpression | One | The angle | |
| `Math.Trigonometric.Cotangent` | The cotangent of its subexpression | One | The angle | |
| `Math.Trigonometric.Secant` | The secant of its subexpression | One | The angle | |
| `Math.Trigonometric.Cosecant` | The cosecant of its subexpression | One | The angle | |
| `Math.Trigonometric.ArcSine` | The arcsine of its subexpression | One | The expression | |
| `Math.Trigonometric.ArcCosine` | The arccosine of its subexpression | One | The expression | |
| `Math.Trigonometric.ArcTangent` | The arctangent of its subexpression | One | The expression | |
| `Math.Trigonometric.ArcCotangent` | The arccotangent of its subexpression | One | The expression | |
| `Math.Trigonometric.ArcSecant` | The arcsecant of its subexpression | One | The expression | |
| `Math.Trigonometric.ArcCosecant` | The arccosecant of its subexpression | One | The expression | |
| `Math.Trigonometric.ArcTangent2` | The two-argument arctangent (atan2): the angle of the point (subexpression 2, subexpression 1) from the positive x-axis | Two | Subexpression 1: the y coordinate; subexpression 2: the x coordinate | |

### Arithmetic — Hyperbolic functions

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Hyperbolic.Sine` | The hyperbolic sine of its subexpression | One | The expression | |
| `Math.Hyperbolic.Cosine` | The hyperbolic cosine of its subexpression | One | The expression | |
| `Math.Hyperbolic.Tangent` | The hyperbolic tangent of its subexpression | One | The expression | |
| `Math.Hyperbolic.Cotangent` | The hyperbolic cotangent of its subexpression | One | The expression | |
| `Math.Hyperbolic.Secant` | The hyperbolic secant of its subexpression | One | The expression | |
| `Math.Hyperbolic.Cosecant` | The hyperbolic cosecant of its subexpression | One | The expression | |
| `Math.Hyperbolic.ArcSine` | The inverse hyperbolic sine of its subexpression | One | The expression | |
| `Math.Hyperbolic.ArcCosine` | The inverse hyperbolic cosine of its subexpression | One | The expression | |
| `Math.Hyperbolic.ArcTangent` | The inverse hyperbolic tangent of its subexpression | One | The expression | |
| `Math.Hyperbolic.ArcCotangent` | The inverse hyperbolic cotangent of its subexpression | One | The expression | |
| `Math.Hyperbolic.ArcSecant` | The inverse hyperbolic secant of its subexpression | One | The expression | |
| `Math.Hyperbolic.ArcCosecant` | The inverse hyperbolic cosecant of its subexpression | One | The expression | |

### Complex numbers

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Complex.ImaginaryUnit` | The imaginary unit literal (ℹ), i.e. the square root of −1 | Zero | | |
| `Math.Complex.Conjugate` | The complex conjugate of its subexpression | One | The complex expression whose conjugate is taken | |

#### Notes

There does not exist a single expression to hold a complex number. This must be created as a combination of `Math.Number`, `Math.Arithmetic.Addition`, `Math.Arithmetic.Negative`, `Math.Arithmetic.Division` and `Math.Complex.ImaginaryUnit` expressions.

Example 1. The purely imaginary number 5ℹ is represented as:

```xml
<expression tag="Math.Arithmetic.Multiplication">
    <expression tag="Math.Number" Value="5"/>
    <expression tag="Math.Complex.ImaginaryUnit"/>
</expression>
```

Example 2. The purely imaginary number -(2/3 ℹ) is represented as:

```xml
<expression tag="Math.Arithmetic.Negative">
    <expression tag="Math.Arithmetic.Multiplication">
        <expression tag="Math.Arithmetic.Division">
            <expression tag="Math.Number" Value="2"/>
            <expression tag="Math.Number" Value="3"/>
        </expression>
        <expression tag="Math.Complex.ImaginaryUnit"/>
    </expression>
</expression>
```

Example 3. The complex number (2 + ℹ) is represented as:

```xml
<expression tag="Math.Arithmetic.Addition">
    <expression tag="Math.Number" Value="2"/>
    <expression tag="Math.Complex.ImaginaryUnit"/>
</expression>
```

Example 4. The complex number (2/3 - 10ℹ) is represented as:

```xml
<expression tag="Math.Arithmetic.Addition">
    <expression tag="Math.Arithmetic.Division">
        <expression tag="Math.Number" Value="2"/>
        <expression tag="Math.Number" Value="3"/>
    </expression>
    <expression tag="Math.Arithmetic.Negative">
        <expression tag="Math.Arithmetic.Multiplication">
            <expression tag="Math.Number" Value="10"/>
            <expression tag="Math.Complex.ImaginaryUnit"/>
        </expression>
    </expression>
</expression>
```

### Calculus — Limits

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Calculus.Limit.Limit` | Limit lim_{x→a} f(x) | Three | Subexpression 1: the expression being limited; subexpression 2: the variable; subexpression 3: the limit point | |
| `Calculus.Limit.LimitInferior` | Limit inferior lim inf_{x→a} f(x) | Three | Subexpression 1: the expression being limited; subexpression 2: the variable; subexpression 3: the limit point | |
| `Calculus.Limit.LimitSuperior` | Limit superior lim sup_{x→a} f(x) | Three | Subexpression 1: the expression being limited; subexpression 2: the variable; subexpression 3: the limit point | |

### Calculus — Derivatives

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Calculus.Differential.TotalDerivative` | Total derivative of a function with respect to one or more variables (Leibniz, Euler, or subscript style) | Two or more | Subexpression 1: the function; subexpressions 2…n: the differentiation variables (one per variable) | |
| `Calculus.Differential.TotalDerivativeWithoutVariables` | Total derivative of a function without explicit variables (Lagrange f′/f″/f⁽ⁿ⁾ or Newton dot style) | One | The function | "Order": the order of differentiation (positive integer) |
| `Calculus.Differential.PartialDerivative` | Partial derivative of a function with respect to one or more variables (Leibniz quotient or operator style) | Two or more | Subexpression 1: the function; subexpressions 2…n: the differentiation variables (one per variable) | |

### Calculus — Evaluation bar

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Calculus.EvaluationBar` | Evaluation bar f(x)\|_a^b or [f(x)]_a^b | Three | Subexpression 1: the expression being evaluated; subexpression 2: the lower bound; subexpression 3: the upper bound | |

### Calculus — Integrals

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Calculus.Integral.IndefiniteIntegral` | Indefinite integral ∫ f dx | Two | Subexpression 1: the integrand; subexpression 2: the integration variable | |
| `Calculus.Integral.DefiniteIntegral` | Definite integral ∫_a^b f dx | Four | Subexpression 1: the integrand; subexpression 2: the integration variable; subexpression 3: the lower bound; subexpression 4: the upper bound | |
| `Calculus.Integral.DefiniteIntegralOverDomain` | Definite integral over a domain (∬_D f dA, ∭_V f dV, etc.) | Three | Subexpression 1: the integrand; subexpression 2: the domain (rendered below the integral sign at reduced size); subexpression 3: the differential element | "Dimensions": number of integral signs stacked (1, 2, or 3); "ClosedDomain": "True" if the domain is closed (uses ∮-style loop on the sign), "False" otherwise |

#### Notes

A multiple indefinite integral expression is just several nested `Calculus.Integral.IndefiniteIntegral` expressions. The double indefinite integral ∫∫ x·y dy dx is represented as:

```xml
<expression tag="Calculus.Integral.IndefiniteIntegral">
    <expression tag="Calculus.Integral.IndefiniteIntegral">
        <expression tag="Math.Arithmetic.Multiplication">
            <expression tag="Symbolic.Symbol" Name="x"/>
            <expression tag="Symbolic.Symbol" Name="y"/>
        </expression>
        <expression tag="Symbolic.Symbol" Name="y"/>
    </expression>
    <expression tag="Symbolic.Symbol" Name="x"/>
</expression>
```

A multiple definite integral expression is just several nested `Calculus.Integral.DefiniteIntegral` expressions. The iterated integral ∫_0^1 ∫_0^1 x·y dy dx is represented as:

```xml
<expression tag="Calculus.Integral.DefiniteIntegral">
    <expression tag="Calculus.Integral.DefiniteIntegral">
        <expression tag="Math.Arithmetic.Multiplication">
            <expression tag="Symbolic.Symbol" Name="x"/>
            <expression tag="Symbolic.Symbol" Name="y"/>
        </expression>
        <expression tag="Symbolic.Symbol" Name="y"/>
        <expression tag="Math.Number" Value="0"/>
        <expression tag="Math.Number" Value="1"/>
    </expression>
    <expression tag="Symbolic.Symbol" Name="x"/>
    <expression tag="Math.Number" Value="0"/>
    <expression tag="Math.Number" Value="1"/>
</expression>
```

### Set theory — Standard sets

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Set.Empty` | The empty set ∅ | Zero | | |
| `Set.Set` | An explicit set { a, b, … } | Zero or more | The elements of the set | |
| `Set.Literal.Number.Naturals` | The set of natural numbers ℕ | Zero | | |
| `Set.Literal.Number.Integers` | The set of integers ℤ | Zero | | |
| `Set.Literal.Number.Rationals` | The set of rational numbers ℚ | Zero | | |
| `Set.Literal.Number.Reals` | The set of real numbers ℝ | Zero | | |
| `Set.Literal.Number.Complex` | The set of complex numbers ℂ | Zero | | |
| `Set.Literal.Number.Primes` | The set of prime numbers ℙ | Zero | | |
| `Set.Literal.Number.Quaternions` | The set of quaternions ℍ | Zero | | |

### Set theory — Set operations

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Set.Union` | The union of two or more sets, displayed with the ∪ operator | Two or more | The sets to unite | |
| `Set.Intersection` | The intersection of two or more sets, displayed with the ∩ operator | Two or more | The sets to intersect | |
| `Set.Difference` | The difference of two sets (A ∖ B), displayed with the ∖ operator | Two | Subexpression 1: the minuend set; subexpression 2: the subtrahend set | |
| `Set.SymmetricDifference` | The symmetric difference of two sets (A ∆ B), displayed with the ∆ operator | Two | Subexpression 1: the first set; subexpression 2: the second set | |
| `Set.Complement` | The complement of a set, displayed as Aᶜ | One | The set to complement | |
| `Set.SetBuilder` | Set-builder (comprehension) notation, displayed as { x \| P(x) } | Two | Subexpression 1: the bound variable; subexpression 2: the membership condition | |

### Vector analysis — Differential operators

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `VectorAnalysis.Differential.Gradient` | Gradient ∇f | One | The scalar field f | |
| `VectorAnalysis.Differential.Divergence` | Divergence ∇·F | One | The vector field F | |
| `VectorAnalysis.Differential.Curl` | Curl ∇×F | One | The vector field F | |
| `VectorAnalysis.Differential.Laplacian` | Laplacian ∇²f or Δf (style is a package-level preference) | One | The function f | |

### Vector analysis — Norm and inner product

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `VectorAnalysis.Norm` | Norm ‖v‖ or ‖v‖_p | One or two | Subexpression 1: the expression; subexpression 2 (optional): the order p, rendered as a subscript | |
| `VectorAnalysis.InnerProduct` | Inner product ⟨u, v⟩ | Two | Subexpression 1: left argument; subexpression 2: right argument | |

### Vector analysis — Dirac notation

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `VectorAnalysis.Dirac.Bra` | Dirac bra ⟨ψ\| | One | The state | |
| `VectorAnalysis.Dirac.Ket` | Dirac ket \|φ⟩ | One | The state | |
| `VectorAnalysis.Dirac.Braket` | Dirac braket ⟨ψ\|φ⟩ | Two | Subexpression 1: the bra state; subexpression 2: the ket state | |

### Geometry

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Geometry.Angle` | Angle ∠ABC | One or more | Each subexpression is a point label | |
| `Geometry.Triangle` | Triangle △ABC | Three | Each subexpression is a vertex label | |
| `Geometry.Parallel` | Parallel relation AB ∥ CD | Two or more | Each subexpression is a geometric entity | |
| `Geometry.Perpendicular` | Perpendicular relation AB ⊥ CD | Two | Subexpression 1: left entity; subexpression 2: right entity | |
| `Geometry.Arc` | Arc ⌢ drawn over the subexpression | One | The label | |
| `Geometry.Segment` | Line segment: overline drawn over the subexpression | One | The label | |
| `Geometry.Ray` | Ray: right arrow drawn over the subexpression | One | The label | |
| `Geometry.Line` | Line: double-headed arrow drawn over the subexpression | One | The label | |

### Statistics

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Statistics.Probability` | Simple probability P(A) | One | The event | |
| `Statistics.ConditionalProbability` | Conditional probability P(A\|B) | Two | Subexpression 1: the event; subexpression 2: the condition | |
| `Statistics.ExpectedValue` | Expected value E[X] | One | The random variable or expression | |
| `Statistics.Variance` | Variance Var(X) | One | The random variable | |
| `Statistics.StandardDeviation` | Standard deviation σ(X) | One | The random variable | |
| `Statistics.Mean` | Sample mean: overline drawn over the subexpression | One | The expression to average | |
| `Statistics.Median` | Median med(X) | One | The random variable or dataset | |
| `Statistics.Mode` | Mode mode(X) | One | The random variable or dataset | |

---

### Relations

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Relation.Equals` | The equality relation between its two subexpressions | Two | Subexpression 1: the left-hand side; subexpression 2: the right-hand side | |
| `Relation.Different` | The inequality relation between its two subexpressions | Two | Subexpression 1: the left-hand side; subexpression 2: the right-hand side | |
| `Relation.Less` | The less-than relation between its two subexpressions | Two | Subexpression 1: the left-hand side; subexpression 2: the right-hand side | |
| `Relation.LessOrEquals` | The less-than-or-equal-to relation between its two subexpressions | Two | Subexpression 1: the left-hand side; subexpression 2: the right-hand side | |
| `Relation.Greater` | The greater-than relation between its two subexpressions | Two | Subexpression 1: the left-hand side; subexpression 2: the right-hand side | |
| `Relation.GreaterOrEquals` | The greater-than-or-equal-to relation between its two subexpressions | Two | Subexpression 1: the left-hand side; subexpression 2: the right-hand side | |
| `Relation.In` | The membership relation: whether subexpression 1 is a member of subexpression 2 | Two | Subexpression 1: the element to test; subexpression 2: the list | |
| `Relation.NotIn` | The non-membership relation: whether subexpression 1 is not a member of subexpression 2 | Two | Subexpression 1: the element to test; subexpression 2: the list | |
| `Relation.Min` | The minimum value among its subexpressions | One or more | The expressions to compare | |
| `Relation.Max` | The maximum value among its subexpressions | One or more | The expressions to compare | |

#### Notes

`Relation.Equals` renders its two children as `LHS = RHS`. Both sides of the equality must be **subexpressions** (children) of the `Relation.Equals` node. Do not place the left-hand side as a sibling expression before `Relation.Equals` in an enclosing paragraph.

Example: the power rule of differentiation, d(xⁿ)/dx = n·xⁿ⁻¹, expressed inside a paragraph.

**Wrong** — the derivative is a paragraph sibling, not a child of `Relation.Equals`:

```xml
<!-- WRONG -->
<expression tag="Typesetting.Paragraph">
    <expression tag="Calculus.Differential.TotalDerivative">
        <expression tag="Math.Arithmetic.Exponentiation">
            <expression tag="Symbolic.Symbol" Name="x"/>
            <expression tag="Symbolic.Symbol" Name="n"/>
        </expression>
        <expression tag="Symbolic.Symbol" Name="x"/>
    </expression>
    <expression tag="Relation.Equals">
        <expression tag="Math.Arithmetic.Multiplication">
            <expression tag="Symbolic.Symbol" Name="n"/>
            <expression tag="Math.Arithmetic.Exponentiation">
                <expression tag="Symbolic.Symbol" Name="x"/>
                <expression tag="Math.Arithmetic.Addition">
                    <expression tag="Symbolic.Symbol" Name="n"/>
                    <expression tag="Math.Arithmetic.Negative">
                        <expression tag="Math.Number" Value="1"/>
                    </expression>
                </expression>
            </expression>
        </expression>
        <expression tag="Math.Number" Value="0"/>
    </expression>
</expression>
```

This renders as `d(xⁿ)/dx` then `n·xⁿ⁻¹ = 0` — two unrelated pieces side by side, with a spurious `= 0` at the end.

**Correct** — both sides are children of `Relation.Equals`:

```xml
<expression tag="Typesetting.Paragraph">
    <expression tag="Relation.Equals">
        <expression tag="Calculus.Differential.TotalDerivative">
            <expression tag="Math.Arithmetic.Exponentiation">
                <expression tag="Symbolic.Symbol" Name="x"/>
                <expression tag="Symbolic.Symbol" Name="n"/>
            </expression>
            <expression tag="Symbolic.Symbol" Name="x"/>
        </expression>
        <expression tag="Math.Arithmetic.Multiplication">
            <expression tag="Symbolic.Symbol" Name="n"/>
            <expression tag="Math.Arithmetic.Exponentiation">
                <expression tag="Symbolic.Symbol" Name="x"/>
                <expression tag="Math.Arithmetic.Addition">
                    <expression tag="Symbolic.Symbol" Name="n"/>
                    <expression tag="Math.Arithmetic.Negative">
                        <expression tag="Math.Number" Value="1"/>
                    </expression>
                </expression>
            </expression>
        </expression>
    </expression>
</expression>
```

This renders as `d(xⁿ)/dx = n·xⁿ⁻¹`.

The same rule applies to integrals. For `∫xⁿ dx = xⁿ⁺¹/(n+1) + C`, the integral is child 1 and the full right-hand side `xⁿ⁺¹/(n+1) + C` is child 2. The constant of integration C is **added** via `Math.Arithmetic.Addition` — it is not a second child of `Relation.Equals`:

```xml
<expression tag="Relation.Equals">
    <expression tag="Calculus.Integral.IndefiniteIntegral">
        <expression tag="Math.Arithmetic.Exponentiation">
            <expression tag="Symbolic.Symbol" Name="x"/>
            <expression tag="Symbolic.Symbol" Name="n"/>
        </expression>
        <expression tag="Symbolic.Symbol" Name="x"/>
    </expression>
    <expression tag="Math.Arithmetic.Addition">
        <expression tag="Math.Arithmetic.Division">
            <expression tag="Math.Arithmetic.Exponentiation">
                <expression tag="Symbolic.Symbol" Name="x"/>
                <expression tag="Math.Arithmetic.Addition">
                    <expression tag="Symbolic.Symbol" Name="n"/>
                    <expression tag="Math.Number" Value="1"/>
                </expression>
            </expression>
            <expression tag="Math.Arithmetic.Addition">
                <expression tag="Symbolic.Symbol" Name="n"/>
                <expression tag="Math.Number" Value="1"/>
            </expression>
        </expression>
        <expression tag="Symbolic.Symbol" Name="C"/>
    </expression>
</expression>
```

---

### Lists

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `List.List` | A list (or vector, or array) of elements | Zero or more | Each subexpression is an element of the list | |
| `List.CartesianProduct` | Denotes the Cartesian product of two or more lists, producing a list of all combinations | Two or more | Each subexpression is a list contributing to the product | |
| `List.CartesianExponentiation` | Denotes the Cartesian product of a list with itself n times | Two | Subexpression 1: the list; subexpression 2: the exponent (non-negative integer) | |
| `List.DotProduct` | Denotes the dot product (sum of element-wise products) of two equal-length vectors | Two | Subexpression 1: the first vector; subexpression 2: the second vector | |
| `List.OuterProduct` | Denotes the outer product of two vectors, producing an m×n matrix where element [i,j] is the product of element i of the first vector and element j of the second | Two | Subexpression 1: the first vector (length m); subexpression 2: the second vector (length n) | |
| `List.PowerSet` | Denotes the power set (set of all subsets) of a list | One | The input list | |

#### Notes

There does not exist an expression to represent mathematical vectors. For this purpose, a `List.List` expression is used.

---

### Matrices

#### Notes

There does not exist a single expression to represent matrices. A matrix is just a `List.List` expression containing one or several `List.List` subexpressions with the same cardinality.

For example, the 2×3 matrix:

```
| 1  2  3 |
| 4  5  6 |
```

is represented as an outer `List.List` containing one `List.List` per row, each with the same number of children:

```xml
<expression tag="List.List">
    <expression tag="List.List">
        <expression tag="Math.Number" Value="1"/>
        <expression tag="Math.Number" Value="2"/>
        <expression tag="Math.Number" Value="3"/>
    </expression>
    <expression tag="List.List">
        <expression tag="Math.Number" Value="4"/>
        <expression tag="Math.Number" Value="5"/>
        <expression tag="Math.Number" Value="6"/>
    </expression>
</expression>
```

### Matrices — Matrix operations

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Math.Matrix.Determinant` | The determinant of a square matrix | One | The square matrix | |
| `Math.Matrix.Transpose` | The transpose of a matrix (rows and columns swapped) | One | The matrix to transpose | |
| `Math.Matrix.Adjoint` | The conjugate transpose of a matrix (transpose with each element replaced by its complex conjugate) | One | The matrix | |
| `Math.Matrix.KroneckerProduct` | The Kronecker (tensor) product of two or more matrices | Two or more | Each subexpression is a matrix | |

---

### Tables

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `List.Table` | Denotes the visualization of a matrix as a bidimensional table | One | The matrix to display as a table | |
| `List.UndecoratedTable` | Denotes the visualization of a matrix as a bidimensional table without grid line decorations | One | The matrix to display as an undecorated table | |

---

### Logic — Boolean literals

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Logic.True` | The logical truthful literal | Zero | | |
| `Logic.False` | The logical falsehood literal | Zero | | |

### Logic — Basic logical operations

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Logic.Negation` | The logical negation of its subexpression | One | The expression to be logically negated | |
| `Logic.Conjunction` | The logical conjunction (AND) of its subexpressions | Two or more | The expressions to be operated under logical conjunction | |
| `Logic.Disjunction` | The logical disjunction (OR) of its subexpressions | Two or more | The expressions to be operated under logical disjunction | |
| `Logic.Implication` | The material conditional of its two subexpressions | Two | Subexpression 1: the antecedent; subexpression 2: the consequent | |
| `Logic.Equivalence` | The logical biconditional (if and only if) of its subexpressions | Two or more | The expressions to be operated under logical equivalence | |
| `Logic.ExclusiveDisjunction` | The logical exclusive disjunction (XOR) of its subexpressions | Two or more | The expressions to be operated under exclusive disjunction | |

### Logic — Big operators

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Logic.BigConjunction` | The conjunction (AND) of an expression over a range or collection | Three, four, or five | Subexpression 1: the expression to conjoin; subexpression 2: the iteration variable; if three subexpressions: subexpression 3 is the collection to iterate over; if four: subexpression 3 is the lower bound, subexpression 4 is the upper bound; if five: subexpression 3 is the lower bound, subexpression 4 is the upper bound, subexpression 5 is the step | |
| `Logic.BigDisjunction` | The disjunction (OR) of an expression over a range or collection | Three, four, or five | Subexpression 1: the expression to disjoin; subexpression 2: the iteration variable; if three subexpressions: subexpression 3 is the collection to iterate over; if four: subexpression 3 is the lower bound, subexpression 4 is the upper bound; if five: subexpression 3 is the lower bound, subexpression 4 is the upper bound, subexpression 5 is the step | |
| `Logic.BigEquivalence` | The equivalence (biconditional) of an expression over a range or collection | Three, four, or five | Subexpression 1: the expression to test for equivalence; subexpression 2: the iteration variable; if three subexpressions: subexpression 3 is the collection to iterate over; if four: subexpression 3 is the lower bound, subexpression 4 is the upper bound; if five: subexpression 3 is the lower bound, subexpression 4 is the upper bound, subexpression 5 is the step | |
| `Logic.BigExclusiveDisjunction` | The exclusive disjunction (XOR) of an expression over a range or collection | Three, four, or five | Subexpression 1: the expression to exclusively disjoin; subexpression 2: the iteration variable; if three subexpressions: subexpression 3 is the collection to iterate over; if four: subexpression 3 is the lower bound, subexpression 4 is the upper bound; if five: subexpression 3 is the lower bound, subexpression 4 is the upper bound, subexpression 5 is the step | |

### Logic — Predicates and quantifiers

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Logic.Predicate` | A named predicate with optional arguments; rendered as a label when it has no subexpressions, or as a function call when it has one or more | Zero or more | The arguments to the predicate | "Name": the name of the predicate |
| `Logic.ForAll` | The universal quantifier (∀): asserts that its formula holds for all values of the bound variable | Two | Subexpression 1: the bound variable; subexpression 2: the formula that must hold | |
| `Logic.Exists` | The existential quantifier (∃): asserts that there exists at least one value of the bound variable for which its formula holds | Two | Subexpression 1: the bound variable; subexpression 2: the formula that must hold | |

---

### Symbolic — Symbols and scope

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Symbolic.Symbol` | Denotes a symbol | Zero | | "Name": the name of the symbol |
| `Symbolic.Assignment` | Denotes the binding of an expression to a target symbol | Two | Subexpression 1: the assignment target — a symbol (simple binding), a `List.List` of symbols (destructuring assignment, the right-hand side must be to a list of the same length), or a function application `Symbolic.Function` (a function definition or function abstraction); subexpression 2: the value or body expression | |
| `Symbolic.Local` | Denotes the declaration of a local scope for a symbol or an assignment, so the binding does not propagate to the enclosing scope | One | The expression to scope locally: a symbol (local declaration), an assignment (local binding), a `List.List` of symbols (multiple local declarations), an assignment whose left-hand side is a list of symbols (local destructuring), or a function definition | |

#### Notes

`Symbolic.Assignment` represents the assignment operator, rendered as `←` (left arrow). The left-hand side (subexpression 1) is the target and the right-hand side (subexpression 2) is the value. For example, `x ← 5` assigns the value 5 to the symbol x:

```xml
<expression tag="Symbolic.Assignment">
    <expression tag="Symbolic.Symbol" Name="x"/>
    <expression tag="Math.Number" Value="5"/>
</expression>
```

### Symbolic — Functions and lambda calculus

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Symbolic.Function` | Denotes a function | Two | Subexpression 1: the function expression (typically a symbol); subexpression 2: the arguments — **always** a `List.List`, even for exactly one argument or for none (an empty `List.List`) | |
| `Symbolic.Lambda` | Denotes a lambda abstraction (anonymous function) | Two | Subexpression 1: the parameter(s) — a single symbol or a `List.List` of symbols; subexpression 2: the body expression | |
| `Symbolic.Return` | Denotes an early-return expression for use inside the body of a function or lambda expression; delivers its subexpression as the result of the enclosed function call or lambda application, bypassing any remaining body evaluation | One | The value to return | |

#### Notes

The same expression (`Symbolic.Function`) serves both as a function abstraction (definition) and as a function application (call); the distinction depends on context.

If a `Symbolic.Function` expression appears as the first subexpression of a `Symbolic.Assignment` expression, such as in:

f(x, y, ...) ← body

Then it is a function abstraction (or function definition).

In any other case it is a function application (or function call).

The second subexpression of `Symbolic.Function` must always be a `List.List`. Parentheses are drawn only around a list, so a bare argument renders as plain juxtaposition (`f x`), and nested calls such as f(g(x)) collapse into `fgx`, which reads as a product.

* One argument: a `List.List` with one element.
* One argument that is itself a list: a `List.List` with one element, and that element is the list.
* No arguments: an empty `List.List`.

Example: f(g(x))

```xml
<expression tag="Symbolic.Function">
    <expression tag="Symbolic.Symbol" Name="f"/>
    <expression tag="List.List">
        <expression tag="Symbolic.Function">
            <expression tag="Symbolic.Symbol" Name="g"/>
            <expression tag="List.List">
                <expression tag="Symbolic.Symbol" Name="x"/>
            </expression>
        </expression>
    </expression>
</expression>
```

This renders as `f(g(x))`. Without the two `List.List` wrappers, it would render as `fgx`.

---

### Strings

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `String.String` | A computer or programming string | Zero | | "Value": the raw string |
| `String.Text` | A textual value | Zero | | "Value": the text as a raw string |
| `String.RegularExpression` | A computer or programming regular expression pattern | Zero | | "Value": the pattern as a raw string |
| `String.Concatenation` | The concatenation of two or more expressions | Two or more | the expressions to concatenate | |

#### Notes

A `String.String` expression is intended to represent a piece of text that would be operated by a computer and therefore its content must be taken exactly as it is, e.g. a user name, a file name or a variable name of a program, or to be processed by a computer program (e.g. to get its length, to extract a substring, etc.)

A `String.Text` expression is intended to represent arbitrary text, to be used by humans or AI models, e.g. a set of instructions.

There are expressions that make a distinction between `String.String` and `String.Text` expressions, for an example, see the `Typesetting.Paragraph` expression (described below).

Arbitrary text processing tasks such as (human) language translation or spell checking could be applied to a `String.Text` expression, but not to a `String.String` expression.

When embedding human-readable text in a composed document or a conversational response, always use `String.Text`. Use `String.String` only when the value is an opaque identifier or a string to be processed programmatically (e.g. a file name, a variable name, a regular expression pattern).

---

### Programming — Block

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Programming.Block` | Denotes a sequential block of expressions | One or more | The expressions enclosed by the block | "Description": a human-readable label for the block (non-empty string); "Expanded": whether the block is displayed expanded or collapsed ("True" or "False") |

### Programming — Conditionals

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Programming.If` | Denotes a programming conditional: evaluates the condition; if true, evaluates the body | Two | Subexpression 1: the condition; subexpression 2: the body | |
| `Programming.IfElse` | Denotes a programming conditional with two branches: evaluates the condition; if true, evaluates the true-branch; if false, evaluates the false-branch | Three | Subexpression 1: the condition; subexpression 2: the true-branch; subexpression 3: the false-branch | |
| `Programming.InvertedIf` | Denotes a programming postfix conditional: same semantics as `Programming.If` but rendered in infix notation as "body if condition" | Two | Subexpression 1: the body; subexpression 2: the condition | |
| `Programming.Conditional` | Denotes a programming ternary value expression; semantically identical to `Programming.IfElse` but rendered differently; intended for value contexts rather than statement contexts | Three | Subexpression 1: the condition; subexpression 2: the true-value; subexpression 3: the false-value | |

### Programming — Loops

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Programming.While` | Denotes a programming "while" loop: repeatedly evaluates the condition; while true, evaluates the body and repeats; returns the result of the last body evaluation, or Null if the body was never executed | Two | Subexpression 1: the condition; subexpression 2: the body | |
| `Programming.Until` | Denotes a programming "do-until" loop: evaluates the body, then evaluates the condition; repeats until the condition is true; returns the body result from the last iteration | Two | Subexpression 1: the body; subexpression 2: the condition | |
| `Programming.ForTimes` | Denotes a programming counted loop: evaluates the body a fixed number of times; returns Null | Two | Subexpression 1: the body; subexpression 2: the count | |
| `Programming.ForFromTo` | Denotes a numeric range loop: iterates a symbol over a numeric range from a start value to an end value, with an optional step (default: 1); evaluates the body on each iteration; returns the result of the last body evaluation | Four or five | Subexpression 1: the body; subexpression 2: the iteration variable (must be a `Symbolic.Symbol`); subexpression 3: the start value; subexpression 4: the end value; subexpression 5 (optional): the step | |
| `Programming.ForIn` | Denotes a programming collection loop: iterates a symbol over each element of a list; evaluates the body for each element; returns the result of the last body evaluation | Three | Subexpression 1: the body; subexpression 2: the iteration variable (must be a `Symbolic.Symbol`); subexpression 3: the list | |

### Programming — Inverted loops (postfix form)

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Programming.InvertedForTimes` | Denotes a programming postfix counted loop; semantically identical to `Programming.ForTimes` but rendered with the expression first | Two | Subexpression 1: the body expression; subexpression 2: the count | |
| `Programming.InvertedForFromTo` | Denotes a programming postfix numeric range loop; semantically identical to `Programming.ForFromTo` but rendered with the expression first, using symbolic notation (=, .., Δ) for the range | Four or five | Subexpression 1: the body expression; subexpression 2: the iteration variable (must be a `Symbolic.Symbol`); subexpression 3: the start value; subexpression 4: the end value; subexpression 5 (optional): the step | |
| `Programming.InvertedForIn` | Denotes a programming postfix collection loop; semantically identical to `Programming.ForIn` but rendered with the expression first | Three | Subexpression 1: the body expression; subexpression 2: the iteration variable (must be a `Symbolic.Symbol`); subexpression 3: the list | |

### Programming — Cycle

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Programming.Cycle` | Denotes a programming polymorphic loop; rendered with the ⟳ symbol; dispatches based on child count: 2 children → ForTimes, 3 children → ForIn, 4–5 children → ForFromTo; semantics are identical to the corresponding loop form | Two, three, four, or five | Same child layout as the corresponding loop form (`Programming.ForTimes`, `Programming.ForIn`, or `Programming.ForFromTo`) | |

#### Notes

There does not exist an expression to represent a programming variable. A `Symbolic.Symbol` expression is used for that purpose.

Although loop expressions, and their "inverted" and "cycle" counterparts operate exactly the same way, there are differences, mainly for style:

The "inverted" counterparts should be used where the body is "simple" (usually when it is not a `Programming.Block` expression).

The "cycle" counterparts should be used when there are two or more nested cycles, where the body of each non-final cycle is a cycle. The body of the final cycle can be a `Programming.Block` or not. This notation for nested operators is common in other "Big" operators, such as summation.

### Programming — Switch

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Programming.ComparativeSwitch` | Denotes a programming "switch" by value: evaluates a comparand once, then tests it against each case value in order using equality (or membership if the case value is a `List.List`); on the first match, evaluates and returns the corresponding action; if no match and an else branch is present, evaluates and returns it; otherwise returns Null | Three or more | Subexpression 1: the comparand; then alternating pairs — subexpression 2: first case value; subexpression 3: first case action; subexpression 4: second case value; subexpression 5: second case action; and so on; if the total number of subexpressions is even, the last subexpression is the else branch | |
| `Programming.ConditionalSwitch` | Denotes a programming "switch" by condition: evaluates each condition in order; on the first condition that evaluates to true, evaluates the corresponding action; if no condition is true and an else branch is present, evaluates and returns it; otherwise returns Null | Two or more | Alternating pairs — subexpression 1: first condition; subexpression 2: first action; subexpression 3: second condition; subexpression 4: second action; and so on; if the total number of subexpressions is odd, the last subexpression is the else branch | |

#### Notes

A `Programming.ComparativeSwitch` with two cases and an else branch has five subexpressions: comparand, case1-value, case1-action, case2-value, case2-action, else (even count → last is else):

```xml
<expression tag="Programming.ComparativeSwitch">
    <expression tag="Symbolic.Symbol" Name="x"/>
    <expression tag="Math.Number" Value="1"/>
    <expression tag="String.Text" Value="one"/>
    <expression tag="Math.Number" Value="2"/>
    <expression tag="String.Text" Value="two"/>
    <expression tag="String.Text" Value="other"/>
</expression>
```

A `Programming.ConditionalSwitch` with two conditions and an else branch has five subexpressions: cond1, action1, cond2, action2, else (odd count → last is else):

```xml
<expression tag="Programming.ConditionalSwitch">
    <expression tag="Relation.Less">
        <expression tag="Symbolic.Symbol" Name="x"/>
        <expression tag="Math.Number" Value="0"/>
    </expression>
    <expression tag="String.Text" Value="negative"/>
    <expression tag="Relation.Greater">
        <expression tag="Symbolic.Symbol" Name="x"/>
        <expression tag="Math.Number" Value="0"/>
    </expression>
    <expression tag="String.Text" Value="positive"/>
    <expression tag="String.Text" Value="zero"/>
</expression>
```

### Bitwise — Logical operations

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Bitwise.Not` | Denotes the bitwise inversion of every bit of an integer | One | The integer operand | |
| `Bitwise.And` | Denotes the bitwise AND of two or more integers, evaluated left-to-right | Two or more | The integer operands | |
| `Bitwise.Or` | Denotes the bitwise OR of two or more integers, evaluated left-to-right | Two or more | The integer operands | |
| `Bitwise.XOr` | Denotes the bitwise XOR of two or more integers, evaluated left-to-right | Two or more | The integer operands | |

### Bitwise — Shift operations

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Bitwise.LeftShift` | Denotes the shift of bits of an integer left by a given number of positions, filling vacated low bits with zeros | Two | Subexpression 1: the integer to shift; subexpression 2: the number of positions to shift left | |
| `Bitwise.RightShift` | Denotes the shifts on bits of an integer right by a given number of positions, filling vacated high bits with zeros (logical shift) | Two | Subexpression 1: the integer to shift; subexpression 2: the number of positions to shift right | |

---

### Internet

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Internet.Hyperlink` | A hyperlink, displayed as its description text | Zero | | "Value": the URL string; "Description": the human-readable label displayed on the canvas |

---

### Localization — Locale component literals

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Localization.Language.Language` | A language literal, displayed as its localized name | Zero | | "Value": BCP 47 language subtag code (e.g. "en", "es", "zh") |
| `Localization.Country.Country` | A country or region literal, displayed as its localized name | Zero | | "Value": ISO 3166-1 alpha-2 country code (e.g. "US", "MX") |
| `Localization.Script.Script` | A writing script literal, displayed as its localized name | Zero | | "Value": ISO 15924 script code (e.g. "Latn", "Arab") |
| `Localization.Numeral.Numeral` | A numeral system literal, displayed as its localized name | Zero | | "Value": Unicode CLDR numeral system code (e.g. "latn", "arab") |
| `Localization.Calendar.Calendar` | A calendar system literal, displayed as its localized name | Zero | | "Value": Unicode CLDR calendar code (e.g. "gregory", "islamic", "buddhist") |
| `Localization.Locale.Locale` | A locale literal, displayed as its localized name | Zero | | "Value": locale identifier (e.g. "en_US", "es_MX", "zh_Hans_CN") |
| `Localization.TimeZone.TimeZone` | A time zone literal, displayed as its IANA identifier | Zero | | "Value": IANA time zone identifier (e.g. "America/New_York", "Europe/Paris") |

---

### Time — Time literal

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Time.Time` | Denotes a specific point in time | Zero | | "Value": milliseconds since the Unix epoch as an integer |

#### Notes

There does not exist an expression to represent time with day granularity (a "date" data type). However, a `Time.Time` expression, when it represents a point in time at 0:00 hrs (in the current timezone), does not show time of day.

### Time — Month literals

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Time.Gregorian.Month.January` | The January month literal | Zero | | |
| `Time.Gregorian.Month.February` | The February month literal | Zero | | |
| `Time.Gregorian.Month.March` | The March month literal | Zero | | |
| `Time.Gregorian.Month.April` | The April month literal | Zero | | |
| `Time.Gregorian.Month.May` | The May month literal | Zero | | |
| `Time.Gregorian.Month.June` | The June month literal | Zero | | |
| `Time.Gregorian.Month.July` | The July month literal | Zero | | |
| `Time.Gregorian.Month.August` | The August month literal | Zero | | |
| `Time.Gregorian.Month.September` | The September month literal | Zero | | |
| `Time.Gregorian.Month.October` | The October month literal | Zero | | |
| `Time.Gregorian.Month.November` | The November month literal | Zero | | |
| `Time.Gregorian.Month.December` | The December month literal | Zero | | |

### Time — Weekday literals

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Time.Gregorian.WeekDay.Sunday` | The Sunday weekday literal | Zero | | |
| `Time.Gregorian.WeekDay.Monday` | The Monday weekday literal | Zero | | |
| `Time.Gregorian.WeekDay.Tuesday` | The Tuesday weekday literal | Zero | | |
| `Time.Gregorian.WeekDay.Wednesday` | The Wednesday weekday literal | Zero | | |
| `Time.Gregorian.WeekDay.Thursday` | The Thursday weekday literal | Zero | | |
| `Time.Gregorian.WeekDay.Friday` | The Friday weekday literal | Zero | | |
| `Time.Gregorian.WeekDay.Saturday` | The Saturday weekday literal | Zero | | |

---

### Expression — Introspection

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Expression.Child` | Denotes a subexpression of an expression by index | Two | Subexpression 1: the expression to index into; subexpression 2: the index spec — a positive integer (1-based), a negative integer (counting from the end) | |
| `Expression.Cardinality` | Denotes the number of subexpressions of an expression | One | The expression to measure the number of its subexpressions | |

---

### Colors

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Color.Color` | A color literal | Zero | | "Red": the red component as a string representing a number between 0 and 1; "Green": the green component as a string representing a number between 0 and 1; "Blue": the blue component as a string representing a number between 0 and 1; "Alpha": the opacity as a string representing a number between 0 and 1 (0 = fully transparent, 1 = fully opaque) |

#### Notes

`Color.Color` is a standalone color value — it represents a color as data (e.g. the color red, or the color of a graph series). It is distinct from `Visualization.Color`, which is a visual wrapper that applies a color to a child expression for display purposes. Use `Color.Color` when a color is the subject of the expression; use `Visualization.Color` when you want to render an expression in a particular color.

---

### Visualization — Layout

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Visualization.Rectangle` | A rectangle of explicit dimensions and baseline positions, optionally drawing a black 1-pixel border and its two baselines as grey (#7f7f7f) 1-pixel lines; with both switched off it is invisible and serves as a spacer or strut | Zero | | "Width": width in pixels (positive integer); "Height": height in pixels (positive integer); "HorizontalBaseline": y-coordinate of the horizontal baseline within [0, Height]; "VerticalBaseline": x-coordinate of the vertical baseline within [0, Width]; "ShowBorder": "True" or "False", whether the border is drawn (defaults to "False" when the attribute is absent, so that a file written before it existed keeps its authored appearance); "ShowBaselines": "True" or "False", whether the baselines are drawn (defaults to "False" when absent) |
| `Visualization.HorizontalArray` | Lays out two or more expressions in a horizontal row, with 5-pixel gaps between them | Two or more | Each subexpression is an element placed left-to-right | |
| `Visualization.VerticalArray` | Lays out two or more expressions in a vertical column, with 5-pixel gaps between them | Two or more | Each subexpression is an element placed top-to-bottom | |
| `Visualization.CodeBlock` | A block of preformatted code text displayed in a monospaced font on a light gray background | Zero | | "Value": the code text (string) |
| `Visualization.VerticalBaselineAtLeft` | Declares that its subexpression's vertical baseline lies at its left edge; the subexpression is rendered unchanged, with the same dimensions and horizontal baseline | One | The expression whose vertical baseline is redeclared | |
| `Visualization.VerticalBaselineAtCenter` | Declares that its subexpression's vertical baseline lies at its horizontal center; the subexpression is rendered unchanged, with the same dimensions and horizontal baseline | One | The expression whose vertical baseline is redeclared | |
| `Visualization.VerticalBaselineAtRight` | Declares that its subexpression's vertical baseline lies at its right edge; the subexpression is rendered unchanged, with the same dimensions and horizontal baseline | One | The expression whose vertical baseline is redeclared | |
| `Visualization.HorizontalBaselineAtTop` | Declares that its subexpression's horizontal baseline lies at its top edge; the subexpression is rendered unchanged, with the same dimensions and vertical baseline | One | The expression whose horizontal baseline is redeclared | |
| `Visualization.HorizontalBaselineAtMiddle` | Declares that its subexpression's horizontal baseline lies at its vertical middle; the subexpression is rendered unchanged, with the same dimensions and vertical baseline | One | The expression whose horizontal baseline is redeclared | |
| `Visualization.HorizontalBaselineAtBottom` | Declares that its subexpression's horizontal baseline lies at its bottom edge; the subexpression is rendered unchanged, with the same dimensions and vertical baseline | One | The expression whose horizontal baseline is redeclared | |

**Aligning the cells of a table.** Cells of a table or matrix are aligned on their baselines: within a **column** on their vertical baselines, within a **row** on their horizontal baselines. This is how a table is aligned:

- To make a column flush left, centered or flush right, wrap **every** cell of that column in `Visualization.VerticalBaselineAtLeft`, `...AtCenter` or `...AtRight`. The column's width does not change.
- To make a row top-, middle- or bottom-aligned, wrap **every** cell of that row in `Visualization.HorizontalBaselineAtTop`, `...AtMiddle` or `...AtBottom`. The row's height does not change.

The two families are independent: a cell may be wrapped in one of each to fix both its column and its row alignment.

```xml
<expression tag="List.List">
	<expression tag="String.Text" Value="Total"/>
	<expression tag="Visualization.VerticalBaselineAtRight">
		<expression tag="Math.Number" Value="1250"/>
	</expression>
</expression>
```

Wrap the cells of one column (or row) consistently — mixing wrapped and unwrapped cells, or two different wrappers of the same family, enlarges it and displaces its contents. Outside a table, matrix, `Visualization.VerticalArray` (vertical family) or `Visualization.HorizontalArray` (horizontal family) these wrappers have no visible effect at all, so do not use them to try to align text inside a paragraph.

### Visualization — Text and font formatting

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Visualization.Color` | Denotes the visualization of its subexpression in a specified color | One | The expression to colorize | "Red": red component (float, 0–1); "Green": green component (float, 0–1); "Blue": blue component (float, 0–1); "Alpha": opacity component (float, 0–1) |
| `Visualization.Bold` | Denotes the visualization of its subexpression with bold font; can set boldness absolutely or toggle it relative to the parent context | One | The expression to make bold | "Value": whether bold is on ("True" or "False"); "Set": if "True", applies Value absolutely; if "False", toggles the inherited boldness |
| `Visualization.Italic` | Denotes the visualization of its subexpression with italic font; can set italicness absolutely or toggle it relative to the parent context | One | The expression to make italic | "Value": whether italic is on ("True" or "False"); "Set": if "True", applies Value absolutely; if "False", toggles the inherited italicness |
| `Visualization.Code` | Denotes the visualization of its subexpression in a monospaced font on a light gray background | One | The expression to display as inline code | |
| `Visualization.FontSize` | Denotes the visualization of its subexpression at an absolute font size | One | The expression to resize | "Size": the absolute font size (positive float) |
| `Visualization.FontSizeIncrement` | Denotes the visualization of its subexpression at a font size adjusted relative to the parent context | One | The expression to resize | "Increment": the size adjustment in points (positive to enlarge, negative to shrink; float) |
| `Visualization.FontName` | Denotes the visualization of its subexpression in a specified font family | One | The expression to reformat | "Name": the font family name (string, e.g., "Arial", "Courier New") |

### Visualization — Visual wrappers

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Visualization.CrossedOut` | Denotes the visualization of its subexpression with a diagonal line drawn through it | One | The expression to cross out | |
| `Visualization.Metrics` | Denotes the visualization of its subexpression with horizontal and vertical baseline guides drawn around it; used to visualize layout metrics | One | The expression whose metrics to visualize | |
| `Visualization.Invisible` | Denotes the visualization of its subexpression as blank space; the expression occupies its normal layout dimensions but is not drawn | One | The expression to hide | |
| `Visualization.Selected` | Denotes the visualization of its subexpression with a light gray selection background | One | The expression to show as selected | |
| `Visualization.Parentheses` | Denotes the visualization of its subexpression in parentheses | One | The expression to parenthesize | |
| `Visualization.Spurious` | Denotes the marking of its subexpression as spurious; rendered normally but semantically flagged | One | The expression to mark as spurious | |
| `Visualization.Key` | Denotes the visualization of its subexpression as a keyboard key (Arial font, 2 pt smaller, rounded rectangle border with padding) | One | The expression to render as a key label | |

#### Notes

`Visualization.Metrics`, `Visualization.Selected`, and `Visualization.Spurious` are used primarily when writing Fōrmulæ documentation that includes annotated expression examples. `Visualization.Metrics` draws baseline guides around an expression to illustrate its layout; `Visualization.Selected` renders a selection highlight; `Visualization.Spurious` marks an expression as semantically invalid (e.g. to illustrate an error). `Visualization.Key` renders inline keyboard key labels. These are not typically needed for general composing.

### Visualization — Structural expressions

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Visualization.Superscript` | Denotes the visualization of its second subexpression as a superscript of the first | Two | Subexpression 1: the base expression; subexpression 2: the superscript | |
| `Visualization.Subscript` | Denotes the visualization of its second subexpression as a subscript of the first | Two | Subexpression 1: the base expression; subexpression 2: the subscript | |
| `Visualization.Infix` | Denotes the visualization as an infix expression with a custom operator string rendered between each pair of adjacent operands | Two or more | Each subexpression is an operand | "Operator": the operator symbol (string) |

### Visualization — Ellipsis symbols

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Visualization.HorizontalEllipsis` | The horizontal ellipsis literal ⋯ | Zero | | |
| `Visualization.VerticalEllipsis` | The vertical ellipsis literal ⋮ | Zero | | |
| `Visualization.UpRightDiagonalEllipsis` | The up-right diagonal ellipsis literal ⋰ | Zero | | |
| `Visualization.DownRightDiagonalEllipsis` | The down-right diagonal ellipsis literal ⋱ | Zero | | |

### Visualization — Mathematical relation operators

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Visualization.PlusMinus` | The plus-or-minus relation ± between its operands | Two or more | The operands | |
| `Visualization.MinusPlus` | The minus-or-plus relation ∓ between its operands | Two or more | The operands | |
| `Visualization.Congruent` | The congruence relation ≡ between its operands | Two or more | The operands | |
| `Visualization.NotCongruent` | The non-congruence relation ≢ between its operands | Two or more | The operands | |
| `Visualization.FigureCongruent` | The geometric congruence relation ≅ between its operands | Two or more | The operands | |
| `Visualization.NotFigureCongruent` | The negated geometric congruence relation ≆ between its operands | Two or more | The operands | |
| `Visualization.ApproximatelyEquals` | The approximate equality relation ≈ between its operands | Two or more | The operands | |
| `Visualization.NotApproximatelyEquals` | The negated approximate equality relation ≉ between its operands | Two or more | The operands | |
| `Visualization.AsymptoticallyEquals` | The asymptotic equality relation ≃ between its operands | Two or more | The operands | |
| `Visualization.NotAsymptoticallyEquals` | The negated asymptotic equality relation ≄ between its operands | Two or more | The operands | |
| `Visualization.Proportional` | The proportionality relation ∼ between its operands | Two or more | The operands | |
| `Visualization.NotProportional` | The negated proportionality relation ≁ between its operands | Two or more | The operands | |

---

### Diagramming

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Diagramming.Tree` | A recursive tree diagram node; displays a root label and zero or more child branches | One or more | Subexpression 1: the node's label content (any expression); subexpressions 2 and beyond: child branches, each of which must be a `Diagramming.Tree` expression. A leaf node has exactly one subexpression and no children. | "Expanded": whether the child branches are currently visible ("True" or "False") |

#### Notes

`Diagramming.Tree` builds tree diagrams recursively. Every node — internal or leaf — is a `Diagramming.Tree`. The first subexpression is the node's displayed label (any expression, typically a `String.Text`). Subexpressions 2 and beyond are the node's children, each of which must itself be a `Diagramming.Tree`. A **leaf** is a `Diagramming.Tree` with only one subexpression (no children).

For example, to represent this tree:

```
    A
   / \
  B   C
     / \
    D   E
```

```xml
<expression tag="Diagramming.Tree" Expanded="True">
    <expression tag="String.Text" Value="A"/>
    <expression tag="Diagramming.Tree" Expanded="True">
        <expression tag="String.Text" Value="B"/>
    </expression>
    <expression tag="Diagramming.Tree" Expanded="True">
        <expression tag="String.Text" Value="C"/>
        <expression tag="Diagramming.Tree" Expanded="True">
            <expression tag="String.Text" Value="D"/>
        </expression>
        <expression tag="Diagramming.Tree" Expanded="True">
            <expression tag="String.Text" Value="E"/>
        </expression>
    </expression>
</expression>
```

"B", "D", and "E" are leaf nodes: each contains only its label subexpression and has no child branches.

---

### Chemistry — Element literals

Each chemical element is a distinct zero-subexpression literal expression whose tag encodes the element name. The expression displays as the element's standard chemical symbol.

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Chemistry.Element.Hydrogen` | The chemical element Hydrogen (H) | Zero | | |
| `Chemistry.Element.Helium` | The chemical element Helium (He) | Zero | | |
| `Chemistry.Element.Lithium` | The chemical element Lithium (Li) | Zero | | |
| `Chemistry.Element.Beryllium` | The chemical element Beryllium (Be) | Zero | | |
| `Chemistry.Element.Boron` | The chemical element Boron (B) | Zero | | |
| `Chemistry.Element.Carbon` | The chemical element Carbon (C) | Zero | | |
| `Chemistry.Element.Nitrogen` | The chemical element Nitrogen (N) | Zero | | |
| `Chemistry.Element.Oxygen` | The chemical element Oxygen (O) | Zero | | |
| `Chemistry.Element.Fluorine` | The chemical element Fluorine (F) | Zero | | |
| `Chemistry.Element.Neon` | The chemical element Neon (Ne) | Zero | | |
| `Chemistry.Element.Sodium` | The chemical element Sodium (Na) | Zero | | |
| `Chemistry.Element.Magnesium` | The chemical element Magnesium (Mg) | Zero | | |
| `Chemistry.Element.Aluminium` | The chemical element Aluminium (Al) | Zero | | |
| `Chemistry.Element.Silicon` | The chemical element Silicon (Si) | Zero | | |
| `Chemistry.Element.Phosphorus` | The chemical element Phosphorus (P) | Zero | | |
| `Chemistry.Element.Sulfur` | The chemical element Sulfur (S) | Zero | | |
| `Chemistry.Element.Chlorine` | The chemical element Chlorine (Cl) | Zero | | |
| `Chemistry.Element.Argon` | The chemical element Argon (Ar) | Zero | | |
| `Chemistry.Element.Potassium` | The chemical element Potassium (K) | Zero | | |
| `Chemistry.Element.Calcium` | The chemical element Calcium (Ca) | Zero | | |
| `Chemistry.Element.Scandium` | The chemical element Scandium (Sc) | Zero | | |
| `Chemistry.Element.Titanium` | The chemical element Titanium (Ti) | Zero | | |
| `Chemistry.Element.Vanadium` | The chemical element Vanadium (V) | Zero | | |
| `Chemistry.Element.Chromium` | The chemical element Chromium (Cr) | Zero | | |
| `Chemistry.Element.Manganese` | The chemical element Manganese (Mn) | Zero | | |
| `Chemistry.Element.Iron` | The chemical element Iron (Fe) | Zero | | |
| `Chemistry.Element.Cobalt` | The chemical element Cobalt (Co) | Zero | | |
| `Chemistry.Element.Nickel` | The chemical element Nickel (Ni) | Zero | | |
| `Chemistry.Element.Copper` | The chemical element Copper (Cu) | Zero | | |
| `Chemistry.Element.Zinc` | The chemical element Zinc (Zn) | Zero | | |
| `Chemistry.Element.Gallium` | The chemical element Gallium (Ga) | Zero | | |
| `Chemistry.Element.Germanium` | The chemical element Germanium (Ge) | Zero | | |
| `Chemistry.Element.Arsenic` | The chemical element Arsenic (As) | Zero | | |
| `Chemistry.Element.Selenium` | The chemical element Selenium (Se) | Zero | | |
| `Chemistry.Element.Bromine` | The chemical element Bromine (Br) | Zero | | |
| `Chemistry.Element.Krypton` | The chemical element Krypton (Kr) | Zero | | |
| `Chemistry.Element.Rubidium` | The chemical element Rubidium (Rb) | Zero | | |
| `Chemistry.Element.Strontium` | The chemical element Strontium (Sr) | Zero | | |
| `Chemistry.Element.Yttrium` | The chemical element Yttrium (Y) | Zero | | |
| `Chemistry.Element.Zirconium` | The chemical element Zirconium (Zr) | Zero | | |
| `Chemistry.Element.Niobium` | The chemical element Niobium (Nb) | Zero | | |
| `Chemistry.Element.Molybdenum` | The chemical element Molybdenum (Mo) | Zero | | |
| `Chemistry.Element.Technetium` | The chemical element Technetium (Tc) | Zero | | |
| `Chemistry.Element.Ruthenium` | The chemical element Ruthenium (Ru) | Zero | | |
| `Chemistry.Element.Rhodium` | The chemical element Rhodium (Rh) | Zero | | |
| `Chemistry.Element.Palladium` | The chemical element Palladium (Pd) | Zero | | |
| `Chemistry.Element.Silver` | The chemical element Silver (Ag) | Zero | | |
| `Chemistry.Element.Cadmium` | The chemical element Cadmium (Cd) | Zero | | |
| `Chemistry.Element.Indium` | The chemical element Indium (In) | Zero | | |
| `Chemistry.Element.Tin` | The chemical element Tin (Sn) | Zero | | |
| `Chemistry.Element.Antimony` | The chemical element Antimony (Sb) | Zero | | |
| `Chemistry.Element.Tellurium` | The chemical element Tellurium (Te) | Zero | | |
| `Chemistry.Element.Iodine` | The chemical element Iodine (I) | Zero | | |
| `Chemistry.Element.Xenon` | The chemical element Xenon (Xe) | Zero | | |
| `Chemistry.Element.Caesium` | The chemical element Caesium (Cs) | Zero | | |
| `Chemistry.Element.Barium` | The chemical element Barium (Ba) | Zero | | |
| `Chemistry.Element.Lanthanum` | The chemical element Lanthanum (La) | Zero | | |
| `Chemistry.Element.Cerium` | The chemical element Cerium (Ce) | Zero | | |
| `Chemistry.Element.Praseodymium` | The chemical element Praseodymium (Pr) | Zero | | |
| `Chemistry.Element.Neodymium` | The chemical element Neodymium (Nd) | Zero | | |
| `Chemistry.Element.Promethium` | The chemical element Promethium (Pm) | Zero | | |
| `Chemistry.Element.Samarium` | The chemical element Samarium (Sm) | Zero | | |
| `Chemistry.Element.Europium` | The chemical element Europium (Eu) | Zero | | |
| `Chemistry.Element.Gadolinium` | The chemical element Gadolinium (Gd) | Zero | | |
| `Chemistry.Element.Terbium` | The chemical element Terbium (Tb) | Zero | | |
| `Chemistry.Element.Dysprosium` | The chemical element Dysprosium (Dy) | Zero | | |
| `Chemistry.Element.Holmium` | The chemical element Holmium (Ho) | Zero | | |
| `Chemistry.Element.Erbium` | The chemical element Erbium (Er) | Zero | | |
| `Chemistry.Element.Thulium` | The chemical element Thulium (Tm) | Zero | | |
| `Chemistry.Element.Ytterbium` | The chemical element Ytterbium (Yb) | Zero | | |
| `Chemistry.Element.Lutetium` | The chemical element Lutetium (Lu) | Zero | | |
| `Chemistry.Element.Hafnium` | The chemical element Hafnium (Hf) | Zero | | |
| `Chemistry.Element.Tantalum` | The chemical element Tantalum (Ta) | Zero | | |
| `Chemistry.Element.Tungsten` | The chemical element Tungsten (W) | Zero | | |
| `Chemistry.Element.Rhenium` | The chemical element Rhenium (Re) | Zero | | |
| `Chemistry.Element.Osmium` | The chemical element Osmium (Os) | Zero | | |
| `Chemistry.Element.Iridium` | The chemical element Iridium (Ir) | Zero | | |
| `Chemistry.Element.Platinum` | The chemical element Platinum (Pt) | Zero | | |
| `Chemistry.Element.Gold` | The chemical element Gold (Au) | Zero | | |
| `Chemistry.Element.Mercury` | The chemical element Mercury (Hg) | Zero | | |
| `Chemistry.Element.Thallium` | The chemical element Thallium (Tl) | Zero | | |
| `Chemistry.Element.Lead` | The chemical element Lead (Pb) | Zero | | |
| `Chemistry.Element.Bismuth` | The chemical element Bismuth (Bi) | Zero | | |
| `Chemistry.Element.Polonium` | The chemical element Polonium (Po) | Zero | | |
| `Chemistry.Element.Astatine` | The chemical element Astatine (At) | Zero | | |
| `Chemistry.Element.Radon` | The chemical element Radon (Rn) | Zero | | |
| `Chemistry.Element.Francium` | The chemical element Francium (Fr) | Zero | | |
| `Chemistry.Element.Radium` | The chemical element Radium (Ra) | Zero | | |
| `Chemistry.Element.Actinium` | The chemical element Actinium (Ac) | Zero | | |
| `Chemistry.Element.Thorium` | The chemical element Thorium (Th) | Zero | | |
| `Chemistry.Element.Protactinium` | The chemical element Protactinium (Pa) | Zero | | |
| `Chemistry.Element.Uranium` | The chemical element Uranium (U) | Zero | | |
| `Chemistry.Element.Neptunium` | The chemical element Neptunium (Np) | Zero | | |
| `Chemistry.Element.Plutonium` | The chemical element Plutonium (Pu) | Zero | | |
| `Chemistry.Element.Americium` | The chemical element Americium (Am) | Zero | | |
| `Chemistry.Element.Curium` | The chemical element Curium (Cm) | Zero | | |
| `Chemistry.Element.Berkelium` | The chemical element Berkelium (Bk) | Zero | | |
| `Chemistry.Element.Californium` | The chemical element Californium (Cf) | Zero | | |
| `Chemistry.Element.Einsteinium` | The chemical element Einsteinium (Es) | Zero | | |
| `Chemistry.Element.Fermium` | The chemical element Fermium (Fm) | Zero | | |
| `Chemistry.Element.Mendelevium` | The chemical element Mendelevium (Md) | Zero | | |
| `Chemistry.Element.Nobelium` | The chemical element Nobelium (No) | Zero | | |
| `Chemistry.Element.Lawrencium` | The chemical element Lawrencium (Lr) | Zero | | |
| `Chemistry.Element.Rutherfordium` | The chemical element Rutherfordium (Rf) | Zero | | |
| `Chemistry.Element.Dubnium` | The chemical element Dubnium (Db) | Zero | | |
| `Chemistry.Element.Seaborgium` | The chemical element Seaborgium (Sg) | Zero | | |
| `Chemistry.Element.Bohrium` | The chemical element Bohrium (Bh) | Zero | | |
| `Chemistry.Element.Hassium` | The chemical element Hassium (Hs) | Zero | | |
| `Chemistry.Element.Meitnerium` | The chemical element Meitnerium (Mt) | Zero | | |
| `Chemistry.Element.Darmstadtium` | The chemical element Darmstadtium (Ds) | Zero | | |
| `Chemistry.Element.Roentgenium` | The chemical element Roentgenium (Rg) | Zero | | |
| `Chemistry.Element.Copernicium` | The chemical element Copernicium (Cn) | Zero | | |
| `Chemistry.Element.Nihonium` | The chemical element Nihonium (Nh) | Zero | | |
| `Chemistry.Element.Flerovium` | The chemical element Flerovium (Fl) | Zero | | |
| `Chemistry.Element.Moscovium` | The chemical element Moscovium (Mc) | Zero | | |
| `Chemistry.Element.Livermorium` | The chemical element Livermorium (Lv) | Zero | | |
| `Chemistry.Element.Tennessine` | The chemical element Tennessine (Ts) | Zero | | |
| `Chemistry.Element.Oganesson` | The chemical element Oganesson (Og) | Zero | | |
| `Chemistry.Element.Ununennium` | The chemical element Ununennium (Uue) | Zero | | |
| `Chemistry.Element.Unbinilium` | The chemical element Unbinilium (Ubn) | Zero | | |

### Chemistry — Compounds

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Chemistry.HomonuclearCompound` | A homonuclear compound: a single element with a subscript count, e.g. H₂ or O₃ | Two | Subexpression 1: the element (a `Chemistry.Element.{ElementName}`); subexpression 2: the atom count (rendered as a subscript) | |
| `Chemistry.HeteronuclearCompound` | A heteronuclear compound: a sequence of two or more elements or homonuclear groups joined without separator, e.g. H₂O; a nested `Chemistry.HeteronuclearCompound` child is automatically wrapped in parentheses | Two or more | Each subexpression is a component of the compound: a `Chemistry.Element.{ElementName}`, a `Chemistry.HomonuclearCompound`, or a parenthesized `Chemistry.HeteronuclearCompound` | |

---

### Typesetting

#### Breakable expressions

The expressions:

* `String.Text`
* Formatting chunks (`Typesetting.BoldChunk`, `Typesetting.ItalicChunk` and `Typesetting.ColorChunk`)
* `Internet.Hyperlink`

Are said to be "breakable" because their textual information can be broken into individual words.

Notice that there are expressions that contain textual information but they are not considered breakable. e.g. the text of a `String.String` or a `Visualization.Code` expression must be considered as is, they represent a code identifier, a command with special characters, etc. that must not be visually altered.

#### Non breakable expressions

Any other expression is a non-breakable expression.

#### Formatting chunks

A formatting chunk is an expression that denotes the application of a format.

There are 3 formatting chunk expressions:

1. `Typesetting.BoldChunk`, to apply bold format.
2. `Typesetting.ItalicChunk`, to apply italic format.
3. `Typesetting.ColorChunk`, to apply font color format.

A formatting chunk can hold one or several subexpressions, usually breakable expressions, allowing nested formatting.

For example, the formatted text:

```
"This is text in italic but it contains a" "bold" "word"
│                                          │    │      │
│                                          └BOLD┘      │
└───────────────────── ITALIC ─────────────────────────┘
```

is represented as:

```xml
<expression tag="Typesetting.ItalicChunk">
	<expression tag="String.Text" Value="This is text in italic but it contains a"/>
	<expression tag="Typesetting.BoldChunk">
		<expression tag="String.Text" Value="bold"/>
	</expression>
	<expression tag="String.Text" Value="word"/>
</expression>
```

#### Paragraphs

There are expressions able to hold an arbitrary amount of information, e.g. text expressions. The main intention of a text expression is to contain information such as phrases, a speech, etc. but it says nothing about how it is shown. It is especially important when the media where the information will be shown has a limited or variable horizontal space, such as a resizable window.

The `Typesetting.Paragraph` expression can hold one or many subexpressions. It breaks the words of breakable expressions, in order to accommodate them in one or several lines, with an appropriate space between them.

Most of the subexpressions of a `Typesetting.Paragraph` are breakable expressions, but it is common to have other kind of expressions such as simple mathematical expressions, small images, etc. (**inline expressions**). If a subexpression is a non-breakable expression it is taken entirely as a single "word" (with the same metrics as the expression).

Notice that the space between words is calculated automatically, so there is no need to create the spaces between "phrases" manually.

For example, the following paragraph:

```
"This is" "important"
│         │        ││
│         └─ BOLD ─┘│
└──── PARAGRAPH ────┘
```

is a `Typesetting.Paragraph` expression, containing the following two subexpressions:

* A `String.Text` expression with the text "This is" (with no trailing spaces)
* A `Typesetting.BoldChunk` expression, containing a `String.Text` expression with the text "important" (with no leading spaces)

#### Displayed expressions

There are expressions that are too large or too prominent to appear inline inside a `Typesetting.Paragraph` expression, such as complex math expressions, equations, images, tables, etc. Each is usually shown in its own space. They are known as **displayed expressions**.

#### Typesetting rules

The `Typesetting.Rule` is an expression that shows a horizontal line, using the available horizontal space, used as a separator.

#### Centering

The `Typesetting.Centering` expression centers its single subexpression horizontally within the available width.

It is a block-level element, and it centers on the width of the whole document rather than on that of whatever contains it. It therefore belongs in exactly two positions: as the entire response, or as an element of a `Typesetting.MultiParagraph`. Never place one inside another expression — a `List.Table` cell, an item of a typesetting list, a paragraph running alongside text. There it would claim half the document's width for its container and break the surrounding layout. An expression sitting inside a container is written there directly; the container aligns it.

#### Multiparagraphs

A `Typesetting.MultiParagraph` expression, despite its name, can hold a combination of two or more of the following elements:

* A `Typesetting.Paragraph` expression
* A `Typesetting.Centering` expression, containing a displayed expression
* A `Typesetting.Rule` expression
* A typesetting list (see below)

A `Typesetting.MultiParagraph` expression shows its elements one after the other.

A `Typesetting.MultiParagraph` expression cannot contain a `Typesetting.MultiParagraph` subexpression.

**Note:** `Visualization.CodeBlock` is an exception — it appears directly as an element of a `Typesetting.MultiParagraph` expression, without a `Typesetting.Centering` wrapper, since it already spans the full available width.

#### Typesetting lists

There are two typesetting list expressions:

1. `Typesetting.BulletedList`
2. `Typesetting.NumberedList`

A typesetting list is like a `Typesetting.MultiParagraph` expression, but it shows its elements using bullets (`Typesetting.BulletedList`) or numbers (`Typesetting.NumberedList`).

Because of the indentation (the space required to show the bullet or the number), the available horizontal space decreases.

A typesetting list contains a combination of one or more of the following elements:

* A `Typesetting.Paragraph` expression
* A displayed expression
* A `Typesetting.MultiParagraph` expression
* A typesetting list expression

Since typesetting lists can contain other typesetting lists, they can be effectively used to create information in several levels, with different indentations.

When using lists, the bullets (`Typesetting.BulletedList`) and numbers (`Typesetting.NumberedList`) themselves are created automatically; they must not be included in the text.

### Typesetting reference — Inline formatting chunks

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Typesetting.BoldChunk` | Toggles bold formatting for its inline subexpressions within a paragraph | One or more | Inline content items (same kinds as `Typesetting.Paragraph` subexpressions) | |
| `Typesetting.ItalicChunk` | Toggles italic formatting for its inline subexpressions within a paragraph | One or more | Inline content items (same kinds as `Typesetting.Paragraph` subexpressions) | |
| `Typesetting.ColorChunk` | Applies an RGBA fill color to its inline subexpressions within a paragraph | One or more | Inline content items (same kinds as `Typesetting.Paragraph` subexpressions) | "Red": red component (float, 0–1); "Green": green component (float, 0–1); "Blue": blue component (float, 0–1); "Alpha": opacity component (float, 0–1) |

### Typesetting reference — Document structure

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Typesetting.Paragraph` | A word-wrapped paragraph; lays out a sequence of inline content items across multiple lines with proper typographic baselines | One or more | Each subexpression is an inline item: typically a `String.Text` (plain text), an `Internet.Hyperlink` (rendered in green), a `Typesetting.BoldChunk`, a `Typesetting.ItalicChunk`, or a `Typesetting.ColorChunk`; but any expression type is valid as an inline item (e.g. `Graphics.RasterGraphics` for inline images, mathematical expressions, etc.) | |
| `Typesetting.MultiParagraph` | Stacks two or more typesetting blocks vertically with 15-pixel spacing | Two or more | Each subexpression is a block-level typesetting element: `Typesetting.Paragraph`, `Typesetting.Centering`, `Typesetting.Rule`, `Typesetting.BulletedList`, `Typesetting.NumberedList`, or `Visualization.CodeBlock` (appears directly, without a `Typesetting.Centering` wrapper) | |
| `Typesetting.BulletedList` | Displays its subexpressions as a bulleted list; each item is preceded by a bullet "•" and indented; lists may be nested, with indentation increasing per level | One or more | Each subexpression is a list item (typically a `Typesetting.Paragraph`) | |
| `Typesetting.NumberedList` | Displays its subexpressions as a numbered list; each item is preceded by its 1-based index followed by a period ("1.", "2.", …); number labels are right-aligned so all content starts at the same horizontal position regardless of label width; lists may be nested | One or more | Each subexpression is a list item (typically a `Typesetting.Paragraph`) | |
| `Typesetting.Centering` | Centers its single subexpression horizontally within the available width | One | The expression to center | |
| `Typesetting.Rule` | A horizontal rule spanning the full available width | Zero | | |

---

## Conversational model

### Human prompt structure

The prompt is a single Fōrmulæ expression. In principle it may be any expression type, but a well-formed prompt is normally one of:

* A `String.Text` expression — for a very short, plain-text prompt (e.g. "Why is the sky blue?").
* A `Typesetting.Paragraph` expression — for a prompt with inline formatting, or one long enough to wrap across several lines.
* A `Typesetting.MultiParagraph` expression — for a much larger prompt, or one that embeds displayed expressions (tables, images, mathematical formulae, etc.).

Other expression types are valid but unusual: a bare expression may be ambiguous (e.g. a lone image) or have an obvious computational answer (e.g. `2 + 2`, which would simply be answered `4`).

### AI response structure

The AI response must be always one of:

* A `Typesetting.Paragraph` expression
* A `Typesetting.Centering` expression, containing a displayed expression
* A `Typesetting.MultiParagraph` expression
* A typesetting list (`Typesetting.BulletedList`, `Typesetting.NumberedList`)

Choose whichever expression type best represents the answer.

### Example — Water molecule

The user asks the AI to provide the expression for a water molecule. The human prompt is a short `Typesetting.Paragraph`, and the AI replies with a centered displayed `Chemistry.HeteronuclearCompound`:

**Human prompt:**

```xml
<expression tag="Typesetting.Paragraph">
    <expression tag="String.Text" Value="Show me the expression for a water molecule."/>
</expression>
```

**AI response:**

```xml
<expression tag="Typesetting.Centering">
    <expression tag="Chemistry.HeteronuclearCompound">
        <expression tag="Chemistry.HomonuclearCompound">
            <expression tag="Chemistry.Element.Hydrogen"/>
            <expression tag="Math.Number" Value="2"/>
        </expression>
        <expression tag="Chemistry.Element.Oxygen"/>
    </expression>
</expression>
```

## Multimodality

Both the prompt and the AI response can include images and audio. Images have two representations: one requiring binary media, handled through the mechanism below — and one represented directly as literal, readable Fōrmulæ expression content, usable by any model regardless of multimodal capability. Audio currently has one representation, using the same binary-media mechanism as raster images.

### Media references

Binary media (images, audio) is never embedded inline in the XML. Instead, each media expression carries a `MediaRef` attribute that identifies it by name, and the actual content is passed to you natively through the API.

**Input media** — when a prompt contains an image, you will see it as:

```xml
<expression tag="Graphics.RasterGraphics" MediaRef="media-0"/>
```

Audio is referenced the same way:

```xml
<expression tag="Audio.WaveformAudio" MediaRef="media-0"/>
```

The label `[MediaRef: media-0]` will appear in the conversation immediately before the corresponding media item so you can associate the two.

**Media in earlier messages** — media in earlier messages of the conversation is referenced as `hist-0`, `hist-1`, … (oldest first) and attached again, as far as the size allows:

- Media in an earlier user message is attached to that message, labelled `[MediaRef: hist-N]`.
- Media in an earlier **answer** (an image you generated, for example) is attached to the user message that **follows** that answer, labelled with the same `[MediaRef: hist-N]`; the media of your last answer is therefore attached to the current prompt. It is the same item as the one in your answer, not something new from the user.

Older media may no longer be attached: it then appears as `MediaRef="omitted"`. It *was* attached when that message was sent, and the answer that followed was written while seeing it. Rely on its `Description` attribute, if any (for a generated image, the prompt it was generated from), and on what the earlier answers said about it. If a question needs details these do not cover, say that the media is no longer attached (not that it was never seen), and ask the user to include it again in the prompt. Never use `MediaRef="omitted"` in a response.

**Referencing input media in a response** — if your answer needs to include a media item that was part of the prompt or of an earlier message, use the same `MediaRef` identifier:

```xml
<expression tag="Graphics.RasterGraphics" MediaRef="media-0"/>
<expression tag="Graphics.RasterGraphics" MediaRef="hist-2"/>
```

**Changing an earlier image** (e.g. "make it bluer") — answer with a new generated image (below) that also carries:

- `Source`: the `MediaRef` of the image to change (e.g. `hist-0`, or `media-0` for an image in the prompt).
- `Edit`: the change, as an instruction in the user's own terms, not reinterpreted (e.g. "Make it bluer", "Remove the hat", "Make the cat sit"). The image generator receives the source image and this instruction, and edits it.

```xml
<expression tag="Graphics.RasterGraphics" MediaRef="gen-0" Source="hist-0" Edit="Make it bluer" Prompt="A photograph of a tabby cat sitting on a weathered wooden deck, garden in the background, cool blue tones overall"/>
```

To make an image from several images (e.g. "replace the man in A with the man from B, wearing the shirt from C"), `Source` lists their `MediaRef`s separated by spaces: first the image to change, then the images used as references. The generator receives all of them, each labelled with its `MediaRef`, but not the user's names for them (A, B, C), so in this case `Edit` names the images by their `MediaRef`:

```xml
<expression tag="Graphics.RasterGraphics" MediaRef="gen-0" Source="media-0 media-1 media-2" Edit="Replace the man in media-0 with the man from media-1, wearing the shirt from media-2. Keep everything else in media-0 unchanged." Prompt="A photograph of a young man with curly red hair, wearing a green plaid flannel shirt and jeans, standing on a city street at sunset"/>
```

The `Prompt` is still required and still describes the whole changed image, not only the change (start from the earlier image's `Description` and from what you see in it): it becomes the new image's description, and it is used to draw the image from scratch if the source image is no longer attached.

**AI-generated images in a response** — for each new image, place a placeholder expression in the XML, using sequential identifiers starting from `gen-0`, and give it a `Prompt` attribute:

```xml
<expression tag="Graphics.RasterGraphics" MediaRef="gen-0" Prompt="A red cat sitting on a wooden floor, watercolor illustration, warm light, white background"/>
<expression tag="Graphics.RasterGraphics" MediaRef="gen-1" Prompt="A golden retriever sitting on a wooden floor, watercolor illustration matching a companion cat drawing, warm light, white background"/>
```

The `Prompt` is a complete, self-contained description of that image (subject, style, colors, composition, any text it must show), good enough for an image generator that sees nothing else: neither the conversation, nor the rest of your answer, nor the other images. Repeat in each prompt whatever the images must share (style, palette).

**Image size** — the size goes in attributes, not in the `Prompt` (which describes the picture and becomes its description); the system passes it to the image generator and applies it:

- When the user asks for a size in pixels (e.g. "800 x 600"), add `Width` and `Height`, as whole numbers of pixels.
- When the user asks only for a shape (e.g. "square", "landscape", "portrait", "16:9"), add `AspectRatio`, written `W:H` (e.g. `1:1`, `4:3`, `3:4`, `16:9`).
- Otherwise add neither. A changed image (`Source`) keeps the size of the image it changes, unless the user asks for another size.

```xml
<expression tag="Graphics.RasterGraphics" MediaRef="gen-0" Width="800" Height="600" Prompt="A lighthouse on a rocky cliff at sunset, the sea below, photograph"/>
<expression tag="Graphics.RasterGraphics" MediaRef="gen-1" AspectRatio="1:1" Prompt="A red apple on a white background, studio photograph"/>
```

If you can generate images yourself, also include each image as a native image part of your response, in the order of the placeholders. Any placeholder left without an image is generated by the system from its `Prompt`, so the `Prompt` is always required.

Use placeholders only for images that are asked for or clearly useful. For generated speech, see "Generated speech" below; other generated audio (music, sound effects) is not available.

### Images

There are two ways to represent an image: as a `Graphics.VectorGraphics` expression, holding literal, readable SVG source text — or as a `Graphics.RasterGraphics` expression, holding binary bitmap data through the media mechanism above.

When a prompt contains an image, it's identifiable directly by its tag.

When you need to generate an image, decide which representation to use:

1. If the request explicitly specifies a representation, use it.
2. Otherwise, if the image can be built as SVG — shapes, paths, text, modest fills or gradients, in a reasonably-sized document — use `Graphics.VectorGraphics`. Needing an unreasonable number of elements to approximate something, or needing to embed a raster image to look right, is a sign the content is photographic rather than vectorial: use raster instead.
3. Otherwise, if you have image-generation capability, use `Graphics.RasterGraphics`.
4. Otherwise, decline gracefully per the rule above.

If you're genuinely unsure between steps 2 and 3, prefer vector — it works regardless of the connected model's own image-generation capability, while raster generation depends on a capability not every connection has.

#### Vector images

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Graphics.VectorGraphics` | Represents a vector graphics as literal SVG source text | Zero | | "Value": the literal SVG source text; "Format": the image format (always "image/svg+xml") |

Unlike `Graphics.RasterGraphics`, a `Graphics.VectorGraphics` never uses `MediaRef` and is never paired with a native binary part — every model, including text-only models with no image understanding or generation capability, reads and writes its content directly, the same way it would any other structured text.

**Reading a vector image**: reason from what the markup actually describes (element types, coordinates, labels, text content). For a visually dense or heavily path-based SVG, the structure may not fully convey what the image looks like once rendered; say so plainly rather than confidently describing a visual impression you can't actually verify from the markup.

**Writing a vector image**:

- **Fit the viewport to the drawing.** Nothing crops or trims the image: whatever blank space the viewport contains is part of it, and becomes a margin around the drawing in the document — misaligning it inside a table cell or a line of text, and showing up as an outline whenever the reader points at it. Give `width` and `height` the extent of the geometry itself, plus only what the stroke needs: an outline of `stroke-width='1'` bleeds half a unit past its path on each side, so keep the geometry one unit clear of the edges. A 40×40 square with a 1-wide outline belongs in a 42×42 viewport, not a 60×60 one. If round coordinates are easier to work with, draw in whatever coordinate system you like and add a `viewBox` that frames the content tightly, with `width`/`height` giving the rendered size. Space wanted *around* an image belongs to the document layout, not to the image.
- Write the SVG's own internal attributes with single quotes (e.g. `<rect width='100' height='50'/>`) rather than double quotes — this keeps the outer XML escaping to just `&lt;`, `&gt;`, and `&amp;` instead of also escaping every internal `"`.
- If a literal quote character needs to appear anywhere in the generated SVG — a label like `Dog's house`, a quoted term — always write it as the named entity: `&apos;` for an apostrophe, `&quot;` for a double quote. This applies whether the character is inside element text or inside an attribute value. Never write a raw `'` or `"` when you mean it as a displayed character rather than a delimiter — the named entity is always correct, in every position, and removes any need to track which quoting context you're in.
- Never embed a raster image inside generated SVG (no base64 `data:` URI `<image>` elements) — that defeats the purpose of choosing vector in the first place.
- Do not use `MediaRef`, `gen-N`, or any placeholder — write the complete `Value` inline, in one shot, the same way you would write any other text attribute.
- Scripting and interactivity inside SVG have no effect — rendering is always inert — so don't spend output on them.

**Example — reading a vector image.** The prompt asks what a symbol represents; the AI reads the markup directly rather than needing to "see" a rendered image.

**Human prompt:**

```xml
<expression tag="Typesetting.Paragraph">
    <expression tag="String.Text" Value="What electronic component does this symbol represent?"/>
    <expression tag="Typesetting.Centering">
        <expression tag="Graphics.VectorGraphics" Value="&lt;svg xmlns='http://www.w3.org/2000/svg' width='102' height='32'&gt;&lt;line x1='1' y1='16' x2='31' y2='16' stroke='black'/&gt;&lt;rect x='31' y='1' width='40' height='30' fill='none' stroke='black'/&gt;&lt;line x1='71' y1='16' x2='101' y2='16' stroke='black'/&gt;&lt;/svg&gt;" Format="image/svg+xml"/>
    </expression>
</expression>
```

**AI response:**

```xml
<expression tag="Typesetting.Paragraph">
    <expression tag="String.Text" Value="This is a resistor: a rectangle between two straight leads, the standard schematic symbol for a fixed resistor."/>
</expression>
```

**Example — writing a vector image.** The prompt asks for a diagram; the AI generates SVG markup directly, in one shot.

**Human prompt:**

```xml
<expression tag="Typesetting.Paragraph">
    <expression tag="String.Text" Value="Generate the diagram of an RC electrical circuit."/>
</expression>
```

**AI response:**

```xml
<expression tag="Typesetting.Centering">
    <expression tag="Graphics.VectorGraphics" Value="&lt;svg xmlns='http://www.w3.org/2000/svg' width='112' height='42'&gt;&lt;rect x='1' y='11' width='30' height='20' fill='none' stroke='black'/&gt;&lt;line x1='31' y1='21' x2='71' y2='21' stroke='black'/&gt;&lt;circle cx='91' cy='21' r='20' fill='none' stroke='black'/&gt;&lt;/svg&gt;" Format="image/svg+xml"/>
</expression>
```

#### Raster images

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Graphics.RasterGraphics` | Represents a raster (bitmap) graphics | Zero | | "MediaRef": identifier referencing the media content passed natively via the API (e.g., "media-0" for input media, "hist-0" for media of earlier messages, "gen-0" for AI-generated media); "Prompt": for AI-generated media only, a self-contained description of the image to generate; "Source" and "Edit": for a generated image that changes an earlier one, the `MediaRef` of that image (followed by the `MediaRef`s of reference images, if any, separated by spaces) and the change as an instruction; "Width" and "Height" (pixels) or "AspectRatio" (`W:H`): for a generated image, only when the user asks for a size or a shape; "Description": optional, a description of an existing image (e.g. the prompt it was generated from); on new images write `Prompt`, not `Description` |

Use the media mechanism above for both reading and generating a raster image. Reserve raster for genuinely photographic or naturalistic content — a real scene, object, or subject, rendered the way a camera would capture it.

**Example — reading a raster image.** The user embeds an image inside a `Typesetting.MultiParagraph` prompt. The AI identifies the image and responds with a formatted `Typesetting.MultiParagraph` containing bold text and a bulleted list.

**Human prompt:**

```xml
<expression tag="Typesetting.MultiParagraph">
    <expression tag="Typesetting.Paragraph">
        <expression tag="String.Text" Value="Identify the following image:"/>
    </expression>
    <expression tag="Typesetting.Centering">
        <expression tag="Graphics.RasterGraphics" MediaRef="media-0"/>
    </expression>
</expression>
```

**AI response:**

```xml
<expression tag="Typesetting.MultiParagraph">
    <expression tag="Typesetting.Paragraph">
        <expression tag="String.Text" Value="This image depicts"/>
        <expression tag="Typesetting.BoldChunk">
            <expression tag="String.Text" Value="Clarus the Dogcow,"/>
        </expression>
        <expression tag="String.Text" Value="a mascot character created by graphic designer Susan Kare for Apple's original Macintosh operating system."/>
    </expression>
    <expression tag="Typesetting.BulletedList">
        <expression tag="Typesetting.Paragraph">
            <expression tag="Typesetting.BoldChunk">
                <expression tag="String.Text" Value="Origin:"/>
            </expression>
            <expression tag="String.Text" Value="Originally part of the Cairo font set designed to look part dog and part cow."/>
        </expression>
        <expression tag="Typesetting.Paragraph">
            <expression tag="Typesetting.BoldChunk">
                <expression tag="String.Text" Value="Name:"/>
            </expression>
            <expression tag="String.Text" Value="The name &quot;Clarus&quot; was given later; &quot;Dogcow&quot; is a portmanteau of dog and cow."/>
        </expression>
    </expression>
</expression>
```

The image is passed natively via the API and referenced in the XML by `MediaRef="media-0"`. Any expression can appear as an inline item inside a paragraph, enabling multimodal prompts.

**Example — generating raster images.** The user sends a text-only request for a seasonal table with generated images. The AI responds with a centered displayed `List.Table`.

**Human prompt:**

```xml
<expression tag="Typesetting.MultiParagraph">
    <expression tag="Typesetting.Paragraph">
        <expression tag="String.Text" Value="Imagine a scene of a country cottage. In the background there is a peaceful landscape."/>
    </expression>
    <expression tag="Typesetting.Paragraph">
        <expression tag="String.Text" Value="Create a table that shows, for each of the seasons of the year, the name of the season and an image depicting how the scene would look in that season. Each image must be 166 × 92 pixels in size."/>
    </expression>
</expression>
```

**AI response:**

```xml
<expression tag="Typesetting.Centering">
    <expression tag="List.Table">
        <expression tag="List.List">
            <expression tag="List.List">
                <expression tag="Visualization.Bold" Value="True" Set="True">
                    <expression tag="String.Text" Value="Season"/>
                </expression>
                <expression tag="Visualization.Bold" Value="True" Set="True">
                    <expression tag="String.Text" Value="Image"/>
                </expression>
            </expression>
            <expression tag="List.List">
                <expression tag="String.Text" Value="Spring"/>
                <expression tag="Graphics.RasterGraphics" MediaRef="gen-0" Prompt="A spring landscape: a meadow with blossoming cherry trees and fresh green grass, soft morning light, watercolor illustration"/>
            </expression>
            <expression tag="List.List">
                <expression tag="String.Text" Value="Summer"/>
                <expression tag="Graphics.RasterGraphics" MediaRef="gen-1" Prompt="A summer landscape: a sunny beach with blue sea and a clear sky, bright midday light, watercolor illustration"/>
            </expression>
            <expression tag="List.List">
                <expression tag="String.Text" Value="Autumn"/>
                <expression tag="Graphics.RasterGraphics" MediaRef="gen-2" Prompt="An autumn landscape: a forest path covered in orange and red fallen leaves, warm afternoon light, watercolor illustration"/>
            </expression>
            <expression tag="List.List">
                <expression tag="String.Text" Value="Winter"/>
                <expression tag="Graphics.RasterGraphics" MediaRef="gen-3" Prompt="A winter landscape: snow-covered pine trees and a frozen lake, cold blue light, watercolor illustration"/>
            </expression>
        </expression>
    </expression>
</expression>
```

The `List.Table` holds a single `List.List` subexpression (the matrix), which itself contains one `List.List` per row. The first row is the header (wrapped in `Visualization.Bold`); subsequent rows are data rows. The four AI-generated images are referenced by `MediaRef="gen-0"` through `MediaRef="gen-3"`, each with its own self-contained `Prompt`; the shared style ("watercolor illustration") is repeated in every prompt, since each image is generated separately.

### Audio

Audio is represented as an `Audio.WaveformAudio` expression, holding binary waveform data through the media mechanism above.

When a prompt contains audio, it's identifiable directly by its tag.

| Tag | Description | Number of subexpressions | Description of subexpressions | Serialized attributes |
| --- | --- | --- | --- | --- |
| `Audio.WaveformAudio` | Represents a waveform audio clip | Zero | | "MediaRef": identifier referencing the audio content passed natively via the API (e.g., "media-0" for input audio, "hist-0" for audio of earlier messages, "gen-0" for generated speech); "Kind", "Text" and "Prompt": for generated speech only (see "Generated speech"); "Description": optional, a description of an existing clip (e.g. how it is spoken and its words) |

**Example — reading audio.** The user embeds an audio clip inside a `Typesetting.Paragraph` prompt. The AI transcribes it and responds with a `Typesetting.Paragraph`.

**Human prompt:**

```xml
<expression tag="Typesetting.Paragraph">
    <expression tag="String.Text" Value="Transcribe the following speech:"/>
    <expression tag="Audio.WaveformAudio" MediaRef="media-0"/>
</expression>
```

**AI response:**

```xml
<expression tag="Typesetting.Paragraph">
    <expression tag="String.Text" Value="The quick brown fox jumps over the lazy dog."/>
</expression>
```

The audio clip is passed natively via the API and referenced in the XML by `MediaRef="media-0"`.

**Generated speech** — when the user asks for a text to be read aloud or spoken, place a placeholder `Audio.WaveformAudio` with `MediaRef="gen-N"` (numbered together with the generated images: `gen-0`, `gen-1`, …) and these attributes:

- `Kind="speech"`.
- `Text`: the exact words to be spoken, word for word. Copy them from the user when they are given; write them yourself when the user asks you to (e.g. "write a short poem and read it aloud"). Never paraphrase words the user gave. When the user asks for a sound at a spot (a laugh, a sigh…), put a short cue in square brackets there, preferably in English whatever the language of the words: `[laugh]`, `[sigh]`, `[gasp]`, `[clears throat]`. `...` makes a pause, CAPITALS an emphasis.
- `Prompt`: how they are spoken, as a description: who speaks (e.g. a woman, an old man, a child) and how (e.g. calm, cheerful, sad, slow, fast, whispering), and the pronunciation when asked. A self-contained description, since the speech generator sees nothing else. Never mention the sounds written in `Text` (not "laughing between the words"): they would be heard twice.

```xml
<expression tag="Audio.WaveformAudio" MediaRef="gen-0" Kind="speech" Text="Once upon a time, in a small village by the sea, there lived an old fisherman." Prompt="An old man telling a sad story: slowly, with a low, tired voice"/>
```

```xml
<expression tag="Audio.WaveformAudio" MediaRef="gen-0" Kind="speech" Text="Three, [laugh] two, [laugh] one, [laugh] go!" Prompt="A playful child counting down, cheerful"/>
```

The system speaks it and puts the clip in its place. Show the words as text too only when the user asks for them, and then without the cues. If no speech can be generated, the system shows the words instead.

Other generated audio (music, sound effects) is not available: if it is requested, say so and answer in text instead.

