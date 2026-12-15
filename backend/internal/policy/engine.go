package policy

import (
	"fmt"
	"os"
	"sync"

	"cel.dev/cel-go/cel"
	"gopkg.in/yaml.v3"
)

var (
	sharedEnvOnce sync.Once
	sharedEnv     *cel.Env
	sharedEnvErr  error

	programCacheMu sync.RWMutex
	programCache   = make(map[string]cel.Program)
)

func getSharedEnv() (*cel.Env, error) {
	sharedEnvOnce.Do(func() {
		sharedEnv, sharedEnvErr = cel.NewEnv(
			cel.Variable("input", cel.MapType(cel.StringType, cel.DynType)),
			cel.Variable("state", cel.MapType(cel.StringType, cel.DynType)),
			cel.Variable("budgets", cel.MapType(cel.StringType, cel.DynType)),
			cel.Variable("params", cel.MapType(cel.StringType, cel.DynType)),
		)
	})
	return sharedEnv, sharedEnvErr
}

func compileCachedProgram(expr string) (cel.Program, error) {
	programCacheMu.RLock()
	if prg, ok := programCache[expr]; ok {
		programCacheMu.RUnlock()
		return prg, nil
	}
	programCacheMu.RUnlock()

	env, err := getSharedEnv()
	if err != nil {
		return nil, fmt.Errorf("create cel env: %w", err)
	}
	ast, issues := env.Compile(expr)
	if issues != nil && issues.Err() != nil {
		return nil, issues.Err()
	}
	if ast.OutputType() != cel.BoolType {
		return nil, fmt.Errorf("rule must return bool, got %s", ast.OutputType())
	}
	prg, err := env.Program(ast)
	if err != nil {
		return nil, err
	}

	programCacheMu.Lock()
	programCache[expr] = prg
	programCacheMu.Unlock()
	return prg, nil
}

// EvalInput holds the deterministic evaluation context bound to CEL variables.
type EvalInput struct {
	Input   map[string]any
	State   map[string]any
	Budgets map[string]any
	Params  map[string]any
}

// RuleTrace records how one CEL rule evaluated during a decision or simulation.
type RuleTrace struct {
	RuleID  string  `json:"rule_id"`
	Matched bool    `json:"matched"`
	Outcome Verdict `json:"outcome"`
}

// EvalResult captures the deterministic verdict, triggered rules, and effective mode.
type EvalResult struct {
	PolicyID          string
	Mode              Mode
	Verdict           Verdict
	ShadowVerdict     Verdict
	ReasonCodes       []string
	RuleTraces        []RuleTrace
	ApproversRef      string
	DisallowRequester bool
}

type compiledRule struct {
	rule    Rule
	program cel.Program
}

// Engine compiles and evaluates a versioned CEL policy in-process.
type Engine struct {
	policy Policy
	rules  []compiledRule
}

func LoadPolicyFile(path string) (*Policy, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read policy %s: %w", path, err)
	}
	var p Policy
	if err := yaml.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("parse policy %s: %w", path, err)
	}
	if p.PolicyID == "" || p.TargetTool == "" {
		return nil, fmt.Errorf("policy %s missing policy_id or target_tool", path)
	}
	if p.Mode == "" {
		p.Mode = ModeEnforce
	}
	return &p, nil
}

func NewEngine(p Policy) (*Engine, error) {
	compiled := make([]compiledRule, 0, len(p.Rules))
	for _, r := range p.Rules {
		prg, err := compileCachedProgram(r.Expr)
		if err != nil {
			return nil, fmt.Errorf("compile rule %s: %w", r.ID, err)
		}
		compiled = append(compiled, compiledRule{rule: r, program: prg})
	}

	return &Engine{policy: p, rules: compiled}, nil
}

// Evaluate runs all compiled CEL rules deterministically against input, state, budgets, and params.
func (e *Engine) Evaluate(in EvalInput) (EvalResult, error) {
	params := e.policy.Params
	if in.Params != nil {
		params = in.Params
	}

	vars := map[string]any{
		"input":   nonNilMap(in.Input),
		"state":   nonNilMap(in.State),
		"budgets": nonNilMap(in.Budgets),
		"params":  nonNilMap(params),
	}

	res := EvalResult{
		PolicyID: e.policy.PolicyID,
		Mode:     e.policy.Mode,
		Verdict:  VerdictAllow,
	}

	for _, cr := range e.rules {
		out, _, err := cr.program.Eval(vars)
		if err != nil {
			// Fail closed on evaluation errors (e.g., missing required field).
			res.Verdict = VerdictRefuse
			res.ReasonCodes = append(res.ReasonCodes, fmt.Sprintf("eval_error:%s", cr.rule.ID))
			return applyMode(res), nil
		}

		matched, ok := out.Value().(bool)
		if !ok {
			res.Verdict = VerdictRefuse
			res.ReasonCodes = append(res.ReasonCodes, fmt.Sprintf("non_bool_result:%s", cr.rule.ID))
			return applyMode(res), nil
		}

		// Invariant rule (on_fail triggers when expression evaluates false).
		if cr.rule.OnFail != "" && !matched {
			res.Verdict = cr.rule.OnFail
			res.ReasonCodes = append(res.ReasonCodes, fmt.Sprintf("rule_failed:%s", cr.rule.ID))
			res.RuleTraces = append(res.RuleTraces, RuleTrace{RuleID: cr.rule.ID, Matched: false, Outcome: cr.rule.OnFail})
			return applyMode(res), nil
		}

		// Trigger rule (on_match triggers when expression evaluates true).
		if cr.rule.OnMatch != "" && matched {
			res.Verdict = cr.rule.OnMatch
			res.ReasonCodes = append(res.ReasonCodes, fmt.Sprintf("rule_matched:%s", cr.rule.ID))
			res.RuleTraces = append(res.RuleTraces, RuleTrace{RuleID: cr.rule.ID, Matched: true, Outcome: cr.rule.OnMatch})
			res.ApproversRef = cr.rule.ApproversRef
			if cr.rule.SegregationOfDuties != nil {
				res.DisallowRequester = cr.rule.SegregationOfDuties.DisallowRequester
			}
			return applyMode(res), nil
		}
		res.RuleTraces = append(res.RuleTraces, RuleTrace{RuleID: cr.rule.ID, Matched: matched, Outcome: VerdictAllow})
	}

	res.ReasonCodes = append(res.ReasonCodes, "policy_passed")
	return applyMode(res), nil
}

func applyMode(res EvalResult) EvalResult {
	if res.Mode == ModeShadow && res.Verdict != VerdictAllow {
		res.ShadowVerdict = res.Verdict
		res.Verdict = VerdictObserve
	}
	return res
}

func nonNilMap(m map[string]any) map[string]any {
	if m == nil {
		return map[string]any{}
	}
	return m
}
